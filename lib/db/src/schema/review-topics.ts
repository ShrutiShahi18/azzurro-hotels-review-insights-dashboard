import { pgTable, serial, integer, text, real, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { reviewsTable } from "./reviews";

/**
 * Operational topics that the AI classifier assigns to each review.
 * A single review can touch multiple topics (e.g. cleanliness + noise).
 */
export const REVIEW_TOPICS = [
  "cleanliness",
  "check_in",
  "reception_staff",
  "noise",
  "facilities",
  "location",
  "room_condition",
  "value_for_money",
] as const;

export type ReviewTopic = (typeof REVIEW_TOPICS)[number];

export const SENTIMENTS = ["positive", "negative", "neutral"] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export const reviewTopicsTable = pgTable(
  "review_topics",
  {
    id: serial("id").primaryKey(),
    reviewId: integer("review_id")
      .notNull()
      .references(() => reviewsTable.id, { onDelete: "cascade" }),
    topic: text("topic").notNull(),
    sentiment: text("sentiment").notNull().default("neutral"),
    // 0.0–1.0: how confident the AI is about this classification
    confidence: real("confidence").notNull().default(1.0),
  },
  (table) => [
    index("review_topics_review_id_idx").on(table.reviewId),
    index("review_topics_topic_idx").on(table.topic),
    index("review_topics_sentiment_idx").on(table.sentiment),
  ],
);

export const insertReviewTopicSchema = createInsertSchema(reviewTopicsTable).omit({
  id: true,
});

export type InsertReviewTopic = z.infer<typeof insertReviewTopicSchema>;
export type ReviewTopicRow = typeof reviewTopicsTable.$inferSelect;
