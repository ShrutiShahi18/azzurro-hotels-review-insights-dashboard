import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  ListReviewsQueryParams,
  ListReviewsResponse,
  GetReviewParams,
  GetReviewResponse,
} from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { cleanQueryParams } from "../lib/query-params";

const router: IRouter = Router();

router.get("/reviews", async (req, res): Promise<void> => {
  const query = ListReviewsQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const {
    propertyId,
    search,
    startDate,
    endDate,
    minRating,
    maxRating,
    topic,
    page = 1,
    pageSize = 20,
  } = query.data;

  const offset = (page - 1) * pageSize;

  // Build dynamic WHERE conditions using raw SQL fragments
  const conditions: string[] = ["1=1"];
  const bindings: unknown[] = [];
  let idx = 1;

  if (propertyId != null) {
    conditions.push(`r.property_id = $${idx++}`);
    bindings.push(propertyId);
  }
  if (search) {
    conditions.push(
      `(r.review_text ILIKE $${idx} OR r.reviewer_name ILIKE $${idx})`,
    );
    bindings.push(`%${search}%`);
    idx++;
  }
  if (startDate) {
    conditions.push(`r.review_date >= $${idx++}`);
    bindings.push(startDate);
  }
  if (endDate) {
    conditions.push(`r.review_date <= $${idx++}`);
    bindings.push(endDate);
  }
  if (minRating != null) {
    conditions.push(`r.rating >= $${idx++}`);
    bindings.push(minRating);
  }
  if (maxRating != null) {
    conditions.push(`r.rating <= $${idx++}`);
    bindings.push(maxRating);
  }
  if (topic) {
    conditions.push(
      `EXISTS (SELECT 1 FROM review_topics rt WHERE rt.review_id = r.id AND rt.topic = $${idx++})`,
    );
    bindings.push(topic);
  }

  const whereClause = conditions.join(" AND ");

  try {
    const [countResult, rowsResult] = await Promise.all([
      pool.query(
        `SELECT COUNT(DISTINCT r.id)::int AS total
         FROM reviews r
         JOIN properties p ON p.id = r.property_id
         WHERE ${whereClause}`,
        bindings,
      ),
      pool.query(
        `SELECT
           r.id,
           r.property_id AS "propertyId",
           p.name        AS "propertyName",
           r.external_id AS "externalId",
           r.reviewer_name AS "reviewerName",
           r.rating,
           r.review_text AS "reviewText",
           r.review_date::text AS "reviewDate",
           r.language,
           r.source,
           r.scraped_at::text  AS "scrapedAt",
           COALESCE(
             json_agg(
               json_build_object(
                 'topic', rt.topic,
                 'sentiment', rt.sentiment,
                 'confidence', rt.confidence
               ) ORDER BY rt.confidence DESC
             ) FILTER (WHERE rt.id IS NOT NULL),
             '[]'
           ) AS topics
         FROM reviews r
         JOIN properties p ON p.id = r.property_id
         LEFT JOIN review_topics rt ON rt.review_id = r.id
         WHERE ${whereClause}
         GROUP BY r.id, p.name
         ORDER BY r.review_date DESC, r.id DESC
         LIMIT $${idx} OFFSET $${idx + 1}`,
        [...bindings, pageSize, offset],
      ),
    ]);

    const total = countResult.rows[0]?.total ?? 0;

    res.json(
      ListReviewsResponse.parse({
        data: rowsResult.rows,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      }),
    );
  } catch (err) {
    throw err;
  }
});

router.get("/reviews/:id", async (req, res): Promise<void> => {
  const params = GetReviewParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = (
    await db.execute(sql`
      SELECT
        r.id,
        r.property_id AS "propertyId",
        p.name        AS "propertyName",
        r.external_id AS "externalId",
        r.reviewer_name AS "reviewerName",
        r.rating,
        r.review_text AS "reviewText",
        r.review_date::text AS "reviewDate",
        r.language,
        r.source,
        r.scraped_at::text  AS "scrapedAt",
        COALESCE(
          json_agg(
            json_build_object(
              'topic', rt.topic,
              'sentiment', rt.sentiment,
              'confidence', rt.confidence
            ) ORDER BY rt.confidence DESC
          ) FILTER (WHERE rt.id IS NOT NULL),
          '[]'
        ) AS topics
      FROM reviews r
      JOIN properties p ON p.id = r.property_id
      LEFT JOIN review_topics rt ON rt.review_id = r.id
      WHERE r.id = ${params.data.id}
      GROUP BY r.id, p.name
    `)
  ).rows;

  if (!row) {
    res.status(404).json({ error: "Review not found" });
    return;
  }

  res.json(GetReviewResponse.parse(row));
});

export default router;
