import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  GetAnalyticsOverviewResponse,
  GetAnalyticsTrendsQueryParams,
  GetAnalyticsTrendsResponse,
  GetAnalyticsSentimentQueryParams,
  GetAnalyticsSentimentResponse,
  GetAnalyticsTopicsQueryParams,
  GetAnalyticsTopicsResponse,
} from "@workspace/api-zod";
import { cleanQueryParams } from "../lib/query-params";

const router: IRouter = Router();

// ─── Overview ────────────────────────────────────────────────────────────────

router.get("/analytics/overview", async (_req, res): Promise<void> => {
  // Portfolio-level KPIs — includes a 4-week rolling avg as fallback when
  // the current week has no reviews yet (e.g. early Monday morning).
  const [kpis] = (
    await db.execute(sql`
      SELECT
        ROUND(AVG(CASE
          WHEN review_date >= date_trunc('week', CURRENT_DATE)
           AND review_date <  date_trunc('week', CURRENT_DATE) + INTERVAL '7 days'
          THEN rating END)::numeric, 2)::float AS "currentWeekAvg",
        ROUND(AVG(CASE
          WHEN review_date >= date_trunc('week', CURRENT_DATE) - INTERVAL '7 days'
           AND review_date <  date_trunc('week', CURRENT_DATE)
          THEN rating END)::numeric, 2)::float AS "prevWeekAvg",
        -- 4-week rolling average used as fallback when current week is empty
        ROUND(AVG(CASE
          WHEN review_date >= date_trunc('week', CURRENT_DATE) - INTERVAL '28 days'
          THEN rating END)::numeric, 2)::float AS "rollingAvg",
        COUNT(*)::int                                         AS "totalReviews",
        COUNT(CASE
          WHEN review_date >= date_trunc('week', CURRENT_DATE)
           AND review_date <  date_trunc('week', CURRENT_DATE) + INTERVAL '7 days'
          THEN 1 END)::int                                    AS "thisWeekReviews"
      FROM reviews
    `)
  ).rows;

  // Per-property breakdown — fall back to all-time avg per property
  // when they have no reviews this week (same pattern)
  const propertyRows = (
    await db.execute(sql`
      SELECT
        p.id                                           AS "propertyId",
        p.name                                         AS "propertyName",
        ROUND(AVG(r.rating)::numeric, 1)::float         AS "avgRating",
        COUNT(r.id)::int                               AS "totalReviews",
        COUNT(CASE
          WHEN r.review_date >= date_trunc('week', CURRENT_DATE)
           AND r.review_date <  date_trunc('week', CURRENT_DATE) + INTERVAL '7 days'
          THEN 1 END)::int                             AS "thisWeekReviews",
        -- trend = most recent week with data vs the one before it (not necessarily "this" calendar week)
        ROUND((
          AVG(CASE
            WHEN r.review_date >= (
              SELECT date_trunc('week', MAX(review_date)::date)
              FROM reviews r2 WHERE r2.property_id = p.id
            ) THEN r.rating::numeric END) -
          AVG(CASE
            WHEN r.review_date >= (
              SELECT date_trunc('week', MAX(review_date)::date) - INTERVAL '7 days'
              FROM reviews r2 WHERE r2.property_id = p.id
            )
             AND r.review_date <  (
              SELECT date_trunc('week', MAX(review_date)::date)
              FROM reviews r2 WHERE r2.property_id = p.id
            ) THEN r.rating::numeric END)
        ), 2)::float AS trend
      FROM properties p
      LEFT JOIN reviews r ON r.property_id = p.id
      GROUP BY p.id, p.name
      ORDER BY "avgRating" DESC NULLS LAST
    `)
  ).rows;

  const rawCurrentWeekAvg = kpis?.currentWeekAvg ?? null;
  const rawPrevWeekAvg    = kpis?.prevWeekAvg    ?? null;
  const rollingAvg        = kpis?.rollingAvg     ?? null;
  const thisWeekReviews   = Number(kpis?.thisWeekReviews ?? 0);

  // Use rolling 4-week avg as the displayed "current" rating when this week
  // has no reviews yet. weekOverWeekChange stays null in that case — there's
  // genuinely no week-over-week comparison to make.
  const currentWeekAvg = rawCurrentWeekAvg ?? rollingAvg;
  const weekOverWeekChange =
    rawCurrentWeekAvg != null && rawPrevWeekAvg != null
      ? parseFloat((Number(rawCurrentWeekAvg) - Number(rawPrevWeekAvg)).toFixed(2))
      : null;

  res.json(
    GetAnalyticsOverviewResponse.parse({
      currentWeekAvg: currentWeekAvg != null ? Number(currentWeekAvg) : null,
      prevWeekAvg: rawPrevWeekAvg != null ? Number(rawPrevWeekAvg) : null,
      weekOverWeekChange,
      totalReviews: kpis?.totalReviews ?? 0,
      thisWeekReviews,
      propertyBreakdown: propertyRows.map((r) => ({
        ...r,
        avgRating: r.avgRating != null ? Number(r.avgRating) : null,
        trend: r.trend != null ? Number(r.trend) : null,
      })),
    }),
  );
});

// ─── Trends ──────────────────────────────────────────────────────────────────

router.get("/analytics/trends", async (req, res): Promise<void> => {
  const query = GetAnalyticsTrendsQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const weeks = query.data.weeks ?? 8;
  const propertyId = query.data.propertyId ?? null;

  const rows = (
    await db.execute(sql`
      SELECT
        to_char(date_trunc('week', r.review_date::date), 'YYYY-MM-DD') AS "weekStart",
        r.property_id  AS "propertyId",
        p.name         AS "propertyName",
        ROUND(AVG(r.rating)::numeric, 2)::float                        AS "avgRating",
        COUNT(r.id)::int                                               AS "reviewCount"
      FROM reviews r
      JOIN properties p ON p.id = r.property_id
      WHERE r.review_date >= CURRENT_DATE - (${weeks} * 7 || ' days')::interval
        ${propertyId != null ? sql`AND r.property_id = ${propertyId}` : sql``}
      GROUP BY "weekStart", r.property_id, p.name
      ORDER BY "weekStart", r.property_id
    `)
  ).rows;

  // Pivot into { weekStart, data: [{ propertyId, propertyName, avgRating, reviewCount }] }
  const weekMap = new Map<
    string,
    {
      propertyId: number;
      propertyName: string;
      avgRating: number | null;
      reviewCount: number;
    }[]
  >();

  for (const row of rows) {
    const weekStart = row.weekStart as string;
    if (!weekMap.has(weekStart)) weekMap.set(weekStart, []);
    weekMap.get(weekStart)!.push({
      propertyId: Number(row.propertyId),
      propertyName: row.propertyName as string,
      avgRating: row.avgRating != null ? Number(row.avgRating) : null,
      reviewCount: Number(row.reviewCount),
    });
  }

  const result = Array.from(weekMap.entries()).map(([weekStart, data]) => ({
    weekStart,
    data,
  }));

  res.json(GetAnalyticsTrendsResponse.parse(result));
});

// ─── Sentiment ───────────────────────────────────────────────────────────────

router.get("/analytics/sentiment", async (req, res): Promise<void> => {
  const query = GetAnalyticsSentimentQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const weeks = query.data.weeks ?? 8;
  const propertyId = query.data.propertyId ?? null;

  const rows = (
    await db.execute(sql`
      SELECT
        to_char(date_trunc('week', r.review_date::date), 'YYYY-MM-DD') AS "weekStart",
        COUNT(CASE WHEN rt.sentiment = 'positive' THEN 1 END)::int     AS positive,
        COUNT(CASE WHEN rt.sentiment = 'negative' THEN 1 END)::int     AS negative,
        COUNT(CASE WHEN rt.sentiment = 'neutral'  THEN 1 END)::int     AS neutral
      FROM reviews r
      JOIN review_topics rt ON rt.review_id = r.id
      WHERE r.review_date >= CURRENT_DATE - (${weeks} * 7 || ' days')::interval
        ${propertyId != null ? sql`AND r.property_id = ${propertyId}` : sql``}
      GROUP BY "weekStart"
      ORDER BY "weekStart"
    `)
  ).rows;

  res.json(GetAnalyticsSentimentResponse.parse(rows));
});

// ─── Topics ──────────────────────────────────────────────────────────────────

router.get("/analytics/topics", async (req, res): Promise<void> => {
  const query = GetAnalyticsTopicsQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { propertyId, startDate, endDate } = query.data;

  const rows = (
    await db.execute(sql`
      SELECT
        rt.topic,
        COUNT(*)::int                                                   AS total,
        COUNT(CASE WHEN rt.sentiment = 'positive' THEN 1 END)::int     AS positive,
        COUNT(CASE WHEN rt.sentiment = 'negative' THEN 1 END)::int     AS negative,
        COUNT(CASE WHEN rt.sentiment = 'neutral'  THEN 1 END)::int     AS neutral
      FROM review_topics rt
      JOIN reviews r ON r.id = rt.review_id
      WHERE 1=1
        ${propertyId != null ? sql`AND r.property_id = ${propertyId}` : sql``}
        ${startDate ? sql`AND r.review_date >= ${startDate}` : sql``}
        ${endDate ? sql`AND r.review_date <= ${endDate}` : sql``}
      GROUP BY rt.topic
      ORDER BY total DESC
    `)
  ).rows;

  const totalNegative = rows.reduce(
    (sum, r) => sum + Number(r.negative ?? 0),
    0,
  );

  const result = rows.map((r) => ({
    topic: r.topic,
    total: Number(r.total),
    positive: Number(r.positive),
    negative: Number(r.negative),
    neutral: Number(r.neutral),
    percentOfNegative:
      totalNegative > 0
        ? parseFloat(
            ((Number(r.negative) / totalNegative) * 100).toFixed(1),
          )
        : 0,
  }));

  res.json(GetAnalyticsTopicsResponse.parse(result));
});

export default router;
