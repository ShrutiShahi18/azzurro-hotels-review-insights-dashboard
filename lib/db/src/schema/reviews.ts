import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  date,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { propertiesTable } from "./properties";

export const reviewsTable = pgTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    propertyId: integer("property_id")
      .notNull()
      .references(() => propertiesTable.id),
    // SHA-256 hash of (propertyId + reviewerName + reviewDate + reviewText)
    // Used for deduplication — prevents re-inserting the same review on re-scrape
    externalId: text("external_id").notNull().unique(),
    reviewerName: text("reviewer_name"),
    // Booking.com uses 1–10 scale
    rating: integer("rating").notNull(),
    reviewText: text("review_text").notNull(),
    reviewDate: date("review_date", { mode: "string" }).notNull(),
    language: text("language").notNull().default("en"),
    source: text("source").notNull().default("booking.com"),
    scrapedAt: timestamp("scraped_at", { withTimezone: true }).notNull().defaultNow(),
    // Flexible bag for scraper-specific extras (room type, trip type, etc.)
    metadata: jsonb("metadata"),
  },
  (table) => [
    index("reviews_property_id_idx").on(table.propertyId),
    index("reviews_review_date_idx").on(table.reviewDate),
    index("reviews_rating_idx").on(table.rating),
  ],
);

export const insertReviewSchema = createInsertSchema(reviewsTable).omit({
  id: true,
  scrapedAt: true,
});

export type InsertReview = z.infer<typeof insertReviewSchema>;
export type Review = typeof reviewsTable.$inferSelect;
