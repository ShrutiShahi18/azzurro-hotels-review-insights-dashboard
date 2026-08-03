import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  ListScraperRunsQueryParams,
  ListScraperRunsResponse,
  TriggerScraperRunBody,
  TriggerScraperRunResponse,
} from "@workspace/api-zod";
import { cleanQueryParams } from "../lib/query-params";
import { runScraperForProperty } from "../services/scraper/scraper-runner";

const router: IRouter = Router();

router.get("/scraper/runs", async (req, res): Promise<void> => {
  const query = ListScraperRunsQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 20;

  const rows = (
    await db.execute(sql`
      SELECT
        sr.id,
        sr.property_id      AS "propertyId",
        p.name              AS "propertyName",
        sr.status,
        sr.started_at::text       AS "startedAt",
        sr.finished_at::text      AS "finishedAt",
        sr.reviews_collected AS "reviewsCollected",
        sr.errors_json      AS "errorsJson"
      FROM scraper_runs sr
      JOIN properties p ON p.id = sr.property_id
      ORDER BY sr.started_at DESC
      LIMIT ${limit}
    `)
  ).rows;

  res.json(ListScraperRunsResponse.parse(rows));
});

router.post("/scraper/run", async (req, res): Promise<void> => {
  const body = TriggerScraperRunBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { propertyId } = body.data;

  // Resolve which properties to scrape
  const propertyRows = (
    await db.execute(sql`
      SELECT id, name, booking_url AS "bookingUrl"
      FROM properties
      ${propertyId != null ? sql`WHERE id = ${propertyId}` : sql``}
      ORDER BY id
    `)
  ).rows as { id: number; name: string; bookingUrl: string }[];

  if (propertyRows.length === 0) {
    res.status(400).json({ error: "No properties found to scrape" });
    return;
  }

  // Create run records and fire scraper async (don't await — respond immediately)
  const runIds: number[] = [];

  for (const prop of propertyRows) {
    const [run] = (
      await db.execute(sql`
        INSERT INTO scraper_runs (property_id, status)
        VALUES (${prop.id}, 'running')
        RETURNING id
      `)
    ).rows as { id: number }[];

    runIds.push(run.id);

    // Fire-and-forget — scraper updates the run record when done
    runScraperForProperty(prop.id, prop.bookingUrl, run.id).catch(() => {
      // Errors are logged and persisted inside the runner
    });
  }

  res.status(202).json(
    TriggerScraperRunResponse.parse({
      message: `Scraper started for ${propertyRows.length} propert${propertyRows.length === 1 ? "y" : "ies"}`,
      runIds,
    }),
  );
});

export default router;
