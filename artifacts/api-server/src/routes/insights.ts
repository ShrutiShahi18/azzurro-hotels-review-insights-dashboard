import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  ListInsightsQueryParams,
  ListInsightsResponse,
  GenerateInsightsBody,
  GenerateInsightsResponse,
} from "@workspace/api-zod";
import { cleanQueryParams } from "../lib/query-params";
import { generateInsight, InsightConfigError, InsightContentError } from "../services/ai/insight-generator";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ─── List insights ────────────────────────────────────────────────────────────

router.get("/insights", async (req, res): Promise<void> => {
  const query = ListInsightsQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { propertyId, weekStart } = query.data;

  const rows = (
    await db.execute(sql`
      SELECT
        i.id,
        i.property_id         AS "propertyId",
        COALESCE(p.name, 'All Properties') AS "propertyName",
        i.week_start::text    AS "weekStart",
        i.topic,
        i.summary_text        AS "summaryText",
        i.generated_at::text  AS "generatedAt"
      FROM insights i
      LEFT JOIN properties p ON p.id = i.property_id
      WHERE 1=1
        ${propertyId != null ? sql`AND i.property_id = ${propertyId}` : sql``}
        ${weekStart ? sql`AND i.week_start = ${weekStart}::date` : sql``}
      ORDER BY i.week_start DESC, i.generated_at DESC
      LIMIT 50
    `)
  ).rows;

  res.json(ListInsightsResponse.parse(rows));
});

// ─── Generate insights ────────────────────────────────────────────────────────

router.post("/insights/generate", async (req, res): Promise<void> => {
  const body = GenerateInsightsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { weekStart, propertyId } = body.data;

  // Fetch the week's reviews grouped by topic (and optionally property)
  const reviewRows = (
    await db.execute(sql`
      SELECT
        r.id,
        r.property_id AS "propertyId",
        p.name        AS "propertyName",
        r.review_text AS "reviewText",
        r.rating,
        r.reviewer_name AS "reviewerName",
        rt.topic,
        rt.sentiment
      FROM reviews r
      JOIN properties p ON p.id = r.property_id
      JOIN review_topics rt ON rt.review_id = r.id
      WHERE r.review_date >= ${weekStart}::date
        AND r.review_date <  (${weekStart}::date + INTERVAL '7 days')
        ${propertyId != null ? sql`AND r.property_id = ${propertyId}` : sql``}
      ORDER BY r.review_date DESC
    `)
  ).rows as {
    id: number;
    propertyId: number;
    propertyName: string;
    reviewText: string;
    rating: number;
    reviewerName: string | null;
    topic: string;
    sentiment: string;
  }[];

  if (reviewRows.length === 0) {
    res.status(400).json({
      error: `No reviews found for week starting ${weekStart}. Try an earlier date.`,
    });
    return;
  }

  // Group reviews by (propertyId|null, topic)
  type GroupKey = `${string}|${string}`;
  const groups = new Map<
    GroupKey,
    {
      propertyId: number | null;
      propertyName: string | null;
      topic: string;
      reviews: { reviewText: string; rating: number; reviewerName: string | null }[];
    }
  >();

  for (const row of reviewRows) {
    // Create per-property groups
    const propKey: GroupKey = `${row.propertyId}|${row.topic}`;
    if (!groups.has(propKey)) {
      groups.set(propKey, {
        propertyId: row.propertyId,
        propertyName: row.propertyName,
        topic: row.topic,
        reviews: [],
      });
    }
    groups.get(propKey)!.reviews.push({
      reviewText: row.reviewText,
      rating: row.rating,
      reviewerName: row.reviewerName,
    });

    // Also create portfolio-wide groups if not filtering by property
    if (propertyId == null) {
      const portfolioKey: GroupKey = `null|${row.topic}`;
      if (!groups.has(portfolioKey)) {
        groups.set(portfolioKey, {
          propertyId: null,
          propertyName: null,
          topic: row.topic,
          reviews: [],
        });
      }
      groups.get(portfolioKey)!.reviews.push({
        reviewText: row.reviewText,
        rating: row.rating,
        reviewerName: row.reviewerName,
      });
    }
  }

  const generatedIds: number[] = [];
  let failedCount = 0;
  let configErrorSeen = false;

  const eligibleGroups = [...groups.values()].filter(g => g.reviews.length >= 2);

  for (const group of eligibleGroups) {
    const avgRating =
      group.reviews.reduce((sum, r) => sum + r.rating, 0) /
      group.reviews.length;

    try {
      const { summaryText } = await generateInsight({
        propertyName: group.propertyName,
        topic: group.topic,
        weekStart,
        reviews: group.reviews,
        avgRating: parseFloat(avgRating.toFixed(1)),
      });

      // Upsert so re-running for the same week replaces stale insights
      const [inserted] = (
        await db.execute(sql`
          INSERT INTO insights (property_id, week_start, topic, summary_text)
          VALUES (
            ${group.propertyId},
            ${weekStart}::date,
            ${group.topic},
            ${summaryText}
          )
          ON CONFLICT (property_id, week_start, topic)
          DO UPDATE SET summary_text = EXCLUDED.summary_text,
                        generated_at = NOW()
          RETURNING id
        `)
      ).rows as { id: number }[];

      if (inserted) generatedIds.push(inserted.id);
    } catch (err) {
      failedCount++;

      if (err instanceof InsightConfigError) {
        // Missing env vars — all subsequent calls will also fail; bail early
        configErrorSeen = true;
        logger.warn("AI integration not configured — aborting insight generation");
        break;
      } else if (err instanceof InsightContentError) {
        // Model returned unusable content — log as warning, not an infra error
        logger.warn(
          { propertyId: group.propertyId, topic: group.topic, err: err.message },
          "Insight content rejected",
        );
      } else {
        logger.error(
          {
            propertyId: group.propertyId,
            topic: group.topic,
            err: err instanceof Error ? err.message : String(err),
          },
          "Insight generation failed for group",
        );
      }
    }
  }

  // Surface configuration errors immediately — no point continuing
  if (configErrorSeen) {
    res.status(503).json({
      error: "AI integration is not configured. Set AI_INTEGRATIONS_OPENAI_BASE_URL and AI_INTEGRATIONS_OPENAI_API_KEY.",
    });
    return;
  }

  // If every eligible group failed, don't silently return an empty list
  if (generatedIds.length === 0 && eligibleGroups.length > 0) {
    res.status(502).json({
      error: `Insight generation failed for all ${failedCount} group(s). Check server logs for details.`,
    });
    return;
  }

  // Partial failures — log summary so ops can investigate without blocking the response
  if (failedCount > 0) {
    logger.warn(
      { succeeded: generatedIds.length, failed: failedCount },
      "Insight generation completed with partial failures",
    );
  }

  // Return the newly generated/updated insight records (matches GenerateInsightsResponse schema)
  // Re-fetch by week + property instead of IDs to avoid sql.raw injection risk
  const resultRows = generatedIds.length > 0
    ? (
        await db.execute(sql`
          SELECT
            i.id,
            i.property_id         AS "propertyId",
            COALESCE(p.name, 'All Properties') AS "propertyName",
            i.week_start::text    AS "weekStart",
            i.topic,
            i.summary_text        AS "summaryText",
            i.generated_at::text  AS "generatedAt"
          FROM insights i
          LEFT JOIN properties p ON p.id = i.property_id
          WHERE i.week_start = ${weekStart}::date
            ${propertyId != null ? sql`AND i.property_id = ${propertyId}` : sql``}
          ORDER BY i.week_start DESC, i.generated_at DESC
        `)
      ).rows
    : [];

  res.json(GenerateInsightsResponse.parse(resultRows));
});

export default router;
