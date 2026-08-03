import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  ListPropertiesResponse,
  GetPropertyParams,
  GetPropertyResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/properties", async (_req, res): Promise<void> => {
  const rows = await db.execute(sql`
    SELECT
      p.id,
      p.name,
      p.booking_url   AS "bookingUrl",
      p.location,
      p.created_at::text                         AS "createdAt",
      ROUND(AVG(r.rating)::numeric, 1)::float   AS "avgRating",
      COUNT(r.id)::int                           AS "totalReviews"
    FROM properties p
    LEFT JOIN reviews r ON r.property_id = p.id
    GROUP BY p.id, p.name, p.booking_url, p.location, p.created_at
    ORDER BY p.id
  `);

  res.json(ListPropertiesResponse.parse(rows.rows));
});

router.get("/properties/:id", async (req, res): Promise<void> => {
  const params = GetPropertyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { id } = params.data;

  const [prop] = (
    await db.execute(sql`
      SELECT
        p.id,
        p.name,
        p.booking_url   AS "bookingUrl",
        p.location,
        p.created_at::text AS "createdAt"
      FROM properties p
      WHERE p.id = ${id}
    `)
  ).rows;

  if (!prop) {
    res.status(404).json({ error: "Property not found" });
    return;
  }

  // Aggregate stats
  const [stats] = (
    await db.execute(sql`
      SELECT
        COUNT(r.id)::int AS "totalReviews",
        COALESCE(ROUND(AVG(r.rating)::numeric, 1), 0)::float AS "avgRating",
        ROUND(AVG(CASE
          WHEN r.review_date >= date_trunc('week', CURRENT_DATE)
           AND r.review_date <  date_trunc('week', CURRENT_DATE) + INTERVAL '7 days'
          THEN r.rating END)::numeric, 1
        )::float AS "weeklyAvgRating",
        ROUND(AVG(CASE
          WHEN r.review_date >= date_trunc('week', CURRENT_DATE) - INTERVAL '7 days'
           AND r.review_date <  date_trunc('week', CURRENT_DATE)
          THEN r.rating END)::numeric, 1
        )::float AS "prevWeekAvgRating"
      FROM reviews r
      WHERE r.property_id = ${id}
    `)
  ).rows;

  const distRows = (
    await db.execute(sql`
      SELECT rating, COUNT(*)::int AS count
      FROM reviews
      WHERE property_id = ${id}
      GROUP BY rating
      ORDER BY rating
    `)
  ).rows;

  res.json(
    GetPropertyResponse.parse({
      ...prop,
      stats: {
        ...stats,
        ratingDistribution: distRows,
      },
    }),
  );
});

export default router;
