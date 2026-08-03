/**
 * Scraper Runner
 *
 * Orchestrates a scrape run for a single property:
 *   1. Attempts live scraping from Booking.com
 *   2. If blocked/failed, logs the error and marks the run as "failed"
 *      (dashboard remains functional on existing seed data)
 *   3. Deduplicates new reviews against the database
 *   4. Persists new reviews and updates the scraper_runs audit record
 *
 * ARCHITECTURE: This runs fire-and-forget from the POST /scraper/run handler.
 * The HTTP response is sent immediately (202 Accepted) and this function runs
 * asynchronously in the background.
 */

import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "../../lib/logger";
import { scrapePropertyReviews } from "./booking-scraper";
import { hashReview } from "./deduplicator";

export async function runScraperForProperty(
  propertyId: number,
  bookingUrl: string,
  runId: number,
): Promise<void> {
  const errors: { message: string; timestamp: string; url?: string }[] = [];
  let reviewsCollected = 0;

  try {
    logger.info({ propertyId, runId }, "Starting scraper run");

    const scraped = await scrapePropertyReviews(bookingUrl, 3);

    logger.info(
      { propertyId, runId, count: scraped.length },
      "Scraper returned reviews, deduplicating",
    );

    for (const review of scraped) {
      const externalId = hashReview(
        propertyId,
        review.reviewerName,
        review.reviewDate,
        review.reviewText,
      );

      try {
        const result = await db.execute(sql`
          INSERT INTO reviews (
            property_id, external_id, reviewer_name, rating,
            review_text, review_date, language, source, metadata
          )
          VALUES (
            ${propertyId},
            ${externalId},
            ${review.reviewerName},
            ${review.rating},
            ${review.reviewText},
            ${review.reviewDate},
            ${review.language},
            'booking.com',
            ${JSON.stringify(review.metadata)}::jsonb
          )
          ON CONFLICT (external_id) DO NOTHING
        `);

        if (result.rowCount && result.rowCount > 0) {
          reviewsCollected++;
        }
      } catch (insertErr) {
        const msg =
          insertErr instanceof Error ? insertErr.message : String(insertErr);
        errors.push({ message: `Insert failed: ${msg}`, timestamp: new Date().toISOString() });
        logger.error({ propertyId, externalId, err: msg }, "Failed to insert review");
      }
    }

    // Mark run as completed
    await db.execute(sql`
      UPDATE scraper_runs
      SET
        status             = 'completed',
        finished_at        = NOW(),
        reviews_collected  = ${reviewsCollected},
        errors_json        = ${JSON.stringify(errors)}::jsonb
      WHERE id = ${runId}
    `);

    logger.info(
      { propertyId, runId, reviewsCollected },
      "Scraper run completed",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    errors.push({
      message,
      timestamp: new Date().toISOString(),
      url: bookingUrl,
    });

    logger.warn(
      { propertyId, runId, err: message },
      "Scraper run failed — dashboard continues on existing data",
    );

    await db.execute(sql`
      UPDATE scraper_runs
      SET
        status            = 'failed',
        finished_at       = NOW(),
        reviews_collected = ${reviewsCollected},
        errors_json       = ${JSON.stringify(errors)}::jsonb
      WHERE id = ${runId}
    `);
  }
}
