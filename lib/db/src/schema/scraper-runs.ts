import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { propertiesTable } from "./properties";

export const SCRAPER_STATUSES = ["running", "completed", "failed"] as const;
export type ScraperStatus = (typeof SCRAPER_STATUSES)[number];

/**
 * Audit log for every scraper run.
 * Lets operators see when data was last collected, how many reviews were found,
 * and inspect errors without digging through server logs.
 */
export const scraperRunsTable = pgTable("scraper_runs", {
  id: serial("id").primaryKey(),
  propertyId: integer("property_id")
    .notNull()
    .references(() => propertiesTable.id),
  status: text("status").notNull().default("running"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  reviewsCollected: integer("reviews_collected").notNull().default(0),
  // Array of { message, timestamp, url } error objects
  errorsJson: jsonb("errors_json"),
});

export const insertScraperRunSchema = createInsertSchema(scraperRunsTable).omit({
  id: true,
  startedAt: true,
});

export type InsertScraperRun = z.infer<typeof insertScraperRunSchema>;
export type ScraperRun = typeof scraperRunsTable.$inferSelect;
