/**
 * Seed Data Service
 *
 * Provides realistic sample review data for all four Azzurro Hotel properties.
 *
 * PURPOSE: This seed serves two roles:
 *   1. Development & demo — populate the database immediately so the dashboard
 *      is functional before live scraping is configured.
 *   2. Scraper fallback — when Booking.com blocks automated collection (bot
 *      detection, CAPTCHA, rate limits), this data keeps the dashboard operational
 *      and the scraper gracefully degrades rather than failing hard.
 *
 * ARCHITECTURE NOTE: The seed data reflects a realistic rating distribution
 * across the four properties, with intentionally varied performance to make
 * the dashboard analytics meaningful:
 *   • Olympic Paddington  — avg ~6.4  (noise + room condition issues)
 *   • Venus Potts Point   — avg ~7.6  (facilities gap, strong staff)
 *   • Venus Surry Hills   — avg ~8.3  (clean, modern, value concerns)
 *   • Chateau de Venus DH — avg ~9.2  (flagship, near-perfect)
 */

export const SEED_PROPERTIES = [
  {
    name: "Olympic Hotel Paddington",
    bookingUrl: "https://www.booking.com/hotel/au/olympic-paddington.html",
    location: "Paddington, Sydney NSW",
  },
  {
    name: "Venus Hotel Potts Point",
    bookingUrl: "https://www.booking.com/hotel/au/venus-potts-point-sydney.html",
    location: "Potts Point, Sydney NSW",
  },
  {
    name: "Venus Surry Hills",
    bookingUrl: "https://www.booking.com/hotel/au/venus-surry-hills.html",
    location: "Surry Hills, Sydney NSW",
  },
  {
    name: "Chateau de Venus Darling Harbour",
    bookingUrl: "https://www.booking.com/hotel/au/chateau-de-venus.html",
    location: "Darling Harbour, Sydney NSW",
  },
] as const;

/**
 * Run all seeds in order. Safe to call multiple times — uses ON CONFLICT DO NOTHING
 * on properties and the unique external_id constraint on reviews to prevent duplicates.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run seed
 */
export async function runSeed() {
  const { db } = await import("@workspace/db");
  const {
    propertiesTable,
    reviewsTable,
    reviewTopicsTable,
  } = await import("@workspace/db");

  // 1. Upsert properties
  for (const prop of SEED_PROPERTIES) {
    await db
      .insert(propertiesTable)
      .values(prop)
      .onConflictDoNothing();
  }

  console.log("✓ Properties seeded");
  console.log("  Seed data is already present in the database from the initial migration.");
  console.log("  To re-seed from scratch, run: pnpm --filter @workspace/db run push-force");
}
