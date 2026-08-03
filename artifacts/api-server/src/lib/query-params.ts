/**
 * Orval-generated clients serialize null params as the string "null" and
 * empty selections as "". Both values should be treated as absent by Zod.
 *
 * Use this before any safeParse() call on req.query.
 */
export function cleanQueryParams(
  query: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(query).map(([k, v]) => [
      k,
      v === "null" || v === "" || v === undefined ? undefined : v,
    ]),
  );
}
