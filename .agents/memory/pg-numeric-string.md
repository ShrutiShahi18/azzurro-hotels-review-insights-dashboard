---
name: PostgreSQL numeric-to-string coercion
description: pg driver returns ROUND(), AVG(), and other numeric aggregates as JS strings, not numbers. Zod number() fails on them.
---

## Rule
Any SQL column that uses `ROUND()`, `AVG()`, `SUM()` or any other aggregate returning `numeric` type must be cast to `::float` (or `::int` for integers) in the SELECT clause before the pg driver serializes it. Otherwise the pg driver returns a JS string and Zod `zod.number()` fails.

**Why:** PostgreSQL's `numeric` type has arbitrary precision and the pg driver conservatively returns it as a string to avoid IEEE 754 rounding loss. Express route Zod validation then sees a string where it expects a number.

**How to apply:** In every SQL query that feeds a Zod schema with `number` fields:
- `ROUND(...) → ROUND(...)::float`
- `AVG(...) → AVG(...)::float` or wrap `ROUND(AVG(...)::numeric, N)::float`
- `COALESCE(ROUND(...), 0) → COALESCE(ROUND(...), 0)::float`
- DATE/TIMESTAMP columns feeding `zod.string()` → `column::text`

Also applies to DATE and TIMESTAMP columns: they come back as JS Date objects, not strings. Cast with `::text` when Zod expects a string.
