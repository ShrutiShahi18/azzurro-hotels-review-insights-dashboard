/**
 * Review Topic Classifier
 *
 * Uses OpenAI (via Replit AI Integrations proxy — no API key required)
 * to classify a review into operational topics with sentiments.
 *
 * Topics are drawn from the REVIEW_TOPICS constant in the DB schema,
 * matching the values already used in the seed data.
 *
 * Why classify server-side rather than at scrape time?
 *   - Decouples scraping from AI latency (scraper runs are fast)
 *   - Allows re-classification if the topic taxonomy changes
 *   - Keeps the scraper focused on one responsibility
 *
 * Output: Array of { topic, sentiment, confidence } objects (1-N per review)
 */

import { logger } from "../../lib/logger";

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
export type Sentiment = "positive" | "negative" | "neutral";

export interface ClassifiedTopic {
  topic: ReviewTopic;
  sentiment: Sentiment;
  confidence: number; // 0.0 – 1.0
}

const SYSTEM_PROMPT = `You are a hotel operations analyst. Your job is to classify guest reviews into operational topics.

Available topics:
- cleanliness: rooms, bathrooms, linens, common areas
- check_in: check-in process, check-out, wait times, booking issues
- reception_staff: front desk staff, concierge, helpfulness, friendliness
- noise: noise from other guests, street noise, construction, thin walls
- facilities: gym, pool, restaurant, bar, parking, amenities
- location: proximity to transport, attractions, value of location
- room_condition: room size, bed quality, temperature, maintenance
- value_for_money: price relative to quality, hidden fees

For each review, return a JSON array of all relevant topics mentioned.
Each item: { "topic": "<topic>", "sentiment": "positive|negative|neutral", "confidence": 0.0-1.0 }

Rules:
- Only include topics explicitly mentioned in the review
- A review should have at least 1 and at most 4 topics
- Confidence reflects how directly the topic is discussed (0.9+ = explicit, 0.5-0.8 = implied)
- Return ONLY valid JSON — no explanation, no markdown`;

interface OpenAIMessage {
  role: string;
  content: string;
}

interface OpenAIChoice {
  message: OpenAIMessage;
}

interface OpenAIResponse {
  choices: OpenAIChoice[];
}

export async function classifyReview(
  reviewText: string,
): Promise<ClassifiedTopic[]> {
  const baseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

  if (!baseUrl || !apiKey) {
    logger.warn("OpenAI integration not configured — returning default topic");
    return [
      { topic: "value_for_money", sentiment: "neutral", confidence: 0.5 },
    ];
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-5.4-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Classify this hotel review:\n\n"${reviewText.slice(0, 1000)}"`,
          },
        ],
        temperature: 0.2,
        max_tokens: 500,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = (await response.json()) as OpenAIResponse;
    const content = data.choices[0]?.message?.content ?? "[]";

    const parsed = JSON.parse(content) as ClassifiedTopic[];

    // Validate and sanitise the response
    return parsed
      .filter(
        (item) =>
          REVIEW_TOPICS.includes(item.topic) &&
          ["positive", "negative", "neutral"].includes(item.sentiment) &&
          typeof item.confidence === "number",
      )
      .slice(0, 4)
      .map((item) => ({
        topic: item.topic,
        sentiment: item.sentiment,
        confidence: Math.min(1.0, Math.max(0.0, item.confidence)),
      }));
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? err.message : String(err) },
      "Review classification failed",
    );
    return [
      { topic: "value_for_money", sentiment: "neutral", confidence: 0.5 },
    ];
  }
}
