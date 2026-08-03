/**
 * AI Insight Generator
 *
 * Analyses a batch of reviews for a given week + property + topic and generates
 * a 3–4 sentence business-level summary a hotel operations manager can act on.
 *
 * Prompt design decisions:
 *   - "Operations manager" persona prevents generic travel-blog prose
 *   - "Actionable" constraint forces the model to mention specific problems
 *   - Rating context helps calibrate whether a week is good or bad
 *   - We include the actual review excerpts (up to 10) for grounding
 *
 * Model choice: gpt-5.4-mini — fast enough for batch insight generation,
 * and this is a relatively structured task that doesn't require the full model.
 */

import { logger } from "../../lib/logger";

export interface InsightInput {
  propertyName: string | null; // null = portfolio-wide
  topic: string;
  weekStart: string; // YYYY-MM-DD
  reviews: {
    reviewText: string;
    rating: number;
    reviewerName: string | null;
  }[];
  avgRating: number | null;
}

export interface GeneratedInsight {
  summaryText: string;
}

const SYSTEM_PROMPT = `You are a hotel operations analyst writing weekly briefings for hotel managers.
Your audience has no time — they read on mobile at 7am.

Rules:
- 3-4 sentences maximum
- Lead with the most impactful finding
- Mention specific issues or praise (not generic statements)
- End with one concrete action the manager can take
- No filler phrases ("It's worth noting", "Overall", "In summary")
- Write in present tense, active voice
- Do NOT use emojis or bullet points`;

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

/**
 * Thrown when the AI integration env vars are not set.
 * Callers can catch this specifically to distinguish "not configured"
 * from "call failed" — do not write placeholder text to the DB for either.
 */
export class InsightConfigError extends Error {
  constructor() {
    super("AI_INTEGRATIONS_OPENAI_BASE_URL / API_KEY not configured");
    this.name = "InsightConfigError";
  }
}

/**
 * Thrown when the model returns an empty, truncated, or suspiciously short
 * response that shouldn't be stored as a real insight.
 */
export class InsightContentError extends Error {
  constructor(reason: string) {
    super(`Model response invalid: ${reason}`);
    this.name = "InsightContentError";
  }
}

const MIN_INSIGHT_LENGTH = 40; // chars — anything shorter is a truncation or refusal

export async function generateInsight(
  input: InsightInput,
): Promise<GeneratedInsight> {
  const baseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

  if (!baseUrl || !apiKey) {
    throw new InsightConfigError();
  }

  const propertyLabel = input.propertyName ?? "all properties";
  const topicLabel = input.topic.replace(/_/g, " ");

  const reviewExcerpts = input.reviews
    .slice(0, 10)
    .map(
      (r, i) =>
        `Review ${i + 1} (${r.rating}/10): "${r.reviewText.slice(0, 200)}"`,
    )
    .join("\n");

  const prompt = `
Property: ${propertyLabel}
Topic: ${topicLabel}
Week starting: ${input.weekStart}
Average rating this week: ${input.avgRating ?? "N/A"}/10
Number of reviews: ${input.reviews.length}

Recent guest reviews mentioning this topic:
${reviewExcerpts}

Write a weekly operations briefing about guest feedback on ${topicLabel} for ${propertyLabel}.
`.trim();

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
        { role: "user", content: prompt },
      ],
      temperature: 0.4,
      max_tokens: 250,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`OpenAI API ${response.status}: ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as OpenAIResponse;
  const content = (data.choices[0]?.message?.content ?? "").trim();

  if (content.length < MIN_INSIGHT_LENGTH) {
    throw new InsightContentError(
      `response too short (${content.length} chars): "${content.slice(0, 60)}"`,
    );
  }

  logger.debug(
    { propertyLabel, topicLabel, weekStart: input.weekStart, chars: content.length },
    "Insight generated",
  );

  return { summaryText: content };
}
