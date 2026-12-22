// Which ingredient rows can turn an infusion bitter, and when. Pure module: no DOM, no fetch.
// Catalogue: cat[id].bitter = false | {cause: "time"|"prep", days? (time only), when: {ru, en}, why: {ru, en}}.
// Row: `bitter` ({ru, en}) replaces the catalogue's `when` for this recipe.

// The hint of a resolved row, or null when it needs no marker. A chosen substitute has its own
// bitterness, so the row's wording applies only while the row shows its own ingredient.
// `ownTiming`: the recipe words its own timing, which then stands alone.
export function bitterHint(row, resolved, cat) {
  const b = cat[resolved.id]?.bitter;
  if (!b || row.role === "base") return null;
  // Rows added after straining are never infused; only their preparation can make them bitter.
  if (b.cause === "time" && row.stage === "finish") return null;
  const own = resolved.alt ? null : row.bitter;
  return {cause: b.cause, when: own ?? b.when, why: b.why, ownTiming: !!own};
}
