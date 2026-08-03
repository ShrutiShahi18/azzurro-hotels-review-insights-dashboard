import { createHash } from "crypto";

/**
 * Generates a stable SHA-256 hash used as the external_id for deduplication.
 *
 * The hash is derived from four fields that together uniquely identify a review:
 *   - propertyId
 *   - reviewerName (or empty string if not available)
 *   - reviewDate   (YYYY-MM-DD)
 *   - reviewText   (first 500 chars to handle minor truncation differences)
 *
 * Why SHA-256? It's collision-resistant for this scale and is available in
 * Node's built-in `crypto` module — no extra dependency needed.
 */
export function hashReview(
  propertyId: number,
  reviewerName: string | null,
  reviewDate: string,
  reviewText: string,
): string {
  const input = [
    String(propertyId),
    (reviewerName ?? "").trim().toLowerCase(),
    reviewDate,
    reviewText.trim().slice(0, 500),
  ].join("|");

  return createHash("sha256").update(input, "utf8").digest("hex");
}
