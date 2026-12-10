// Each visitor counts once: their most recent non-deleted comment that has stars.
export function ratingFor(rows) {
  const latest = new Map();
  for (const r of rows) {
    if (r.deleted_at || r.stars == null) continue;
    const prev = latest.get(r.visitor_id);
    if (!prev || r.created_at >= prev.created_at) latest.set(r.visitor_id, r);
  }
  const count = latest.size;
  if (count === 0) return { avg: null, count: 0 };
  let sum = 0;
  for (const r of latest.values()) sum += r.stars;
  return { avg: Math.round((sum / count) * 10) / 10, count };
}
