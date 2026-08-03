---
name: Orval null query param serialization
description: Orval-generated clients send null values as the literal string "null" in query params. Server-side Zod coercion fails on this for number fields.
---

## Rule
Orval-generated API clients serialize JS `null` values as the string `"null"` in URL query params (not omitting them). `zod.coerce.number().nullish()` fails when it receives `"null"` because `Number("null") === NaN`.

**Why:** Orval's URL builder does `value === null ? 'null' : String(value)` — it intentionally keeps null values in the query string rather than dropping them.

**Fix:** Add a `cleanQueryParams` utility (see `artifacts/api-server/src/lib/query-params.ts`) that converts `"null"` and `""` to `undefined` before passing to Zod's `safeParse`. Apply it on every `req.query` parse:
```ts
const query = MyQueryParams.safeParse(cleanQueryParams(req.query as Record<string, unknown>));
```

**How to apply:** Add this to every Express route that validates query params from an Orval-generated client.
