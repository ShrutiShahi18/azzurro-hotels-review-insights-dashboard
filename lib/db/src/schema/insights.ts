import { pgTable, serial, integer, text, date, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { propertiesTable } from "./properties";

/**
 * AI-generated weekly business insights.
 * property_id = NULL means the insight covers all properties (portfolio-level).
 */
export const insightsTable = pgTable(
  "insights",
  {
    id: serial("id").primaryKey(),
    // NULL = portfolio-wide insight
    propertyId: integer("property_id").references(() => propertiesTable.id),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    // NULL = general insight, otherwise scoped to a specific operational topic
    topic: text("topic"),
    summaryText: text("summary_text").notNull(),
    // Raw aggregation data used to generate this insight (for audit / re-generation)
    dataJson: jsonb("data_json"),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("insights_property_id_idx").on(table.propertyId),
    index("insights_week_start_idx").on(table.weekStart),
  ],
);

export const insertInsightSchema = createInsertSchema(insightsTable).omit({
  id: true,
  generatedAt: true,
});

export type InsertInsight = z.infer<typeof insertInsightSchema>;
export type Insight = typeof insightsTable.$inferSelect;
