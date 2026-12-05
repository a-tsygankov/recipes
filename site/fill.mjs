// Jar fill: how much of a recipe fits a jar. Pure module: no DOM, no fetch.
// Formula: spec "Calculation" (docs/superpowers/specs/2026-12-04-jar-calculator-design.md).
import { resolveRow } from "./subs.mjs";
import { profileVolume } from "./jar.mjs";
import { countStep, roundCount } from "./units.mjs";

const TSP_ML = 4.93;
const TBSP_ML = 14.79;
const PACKING = 0.6;
const BOTTLES = [500, 700, 750, 1000, 1750];

const upper = q => (Array.isArray(q) ? q[q.length - 1] : q);
const lower = q => (Array.isArray(q) ? q[0] : q);

// True volume (ml) of a row at the given quantity. `row` is a raw or resolved
// row: {id, qty, unit, measure?}. Taste rows and pinches take no room.
function volumeOf(row, cat, qty) {
  if (row.measure === "taste" || row.unit === "pinch") return 0;
  const ing = cat[row.id];
  const fail = what => { throw new Error(`No ${what} for ingredient "${row.id}" (unit ${row.unit})`); };
  if (!ing) fail("catalogue entry");
  const need = v => (Number.isFinite(v) && v > 0 ? v : fail("conversion data"));
  const mlPerG = () => need(ing.mlPerG);
  switch (row.unit) {
    case "ml": return qty;
    case "g": return qty * mlPerG();
    case "tsp":
      return ing.kind === "liquid" ? qty * TSP_ML : qty * need(ing.gPerTsp) * mlPerG();
    case "tbsp":
      return ing.kind === "liquid" ? qty * TBSP_ML : qty * 3 * need(ing.gPerTsp) * mlPerG();
    default: { // counted: pc, strip, pod, stick, leaf, sprig, ...
      const grams = row.unit === "pc" && ing.gPerFruit != null ? ing.gPerFruit : ing.gPerPiece;
      return qty * need(grams) * mlPerG();
    }
  }
}

// Volume at the upper end of a range (what the fill is sized for).
export function displacedMl(row, cat) {
  return volumeOf(row, cat, upper(row.qty));
}

// Nearest whole-bottle combination: for each size with at least one bottle,
// the remainder is ml - count*size; smallest remainder wins, tie -> larger size.
export function bottleSplit(ml) {
  if (!(ml >= BOTTLES[0])) return null;
  let best = null;
  for (const size of BOTTLES) {
    const count = Math.floor(ml / size);
    if (count < 1) continue;
    const rem = ml - count * size;
    if (!best || rem < best.rem || (rem === best.rem && size > best.size)) best = { size, count, rem };
  }
  const rem = Math.round(best.rem);
  return { size: best.size, count: best.count, rem: rem < 10 ? 0 : rem };
}

// Rounds a counted quantity to its shown step; "down" floors instead (never below one step).
const roundTo = (v, step, down) => (down ? Math.max(step, Math.floor(v / step + 1e-9) * step) : roundCount(v, step));
const mapQty = (q, f) => (Array.isArray(q) ? q.map(f) : f(q));

export function computeBatch({ recipe, cat, jar, headspace = 0.05, choices = {} }) {
  const brim = jar ? profileVolume(jar.profile) : null;
  if (jar && !(Number.isFinite(brim) && brim > 0)) {
    throw new RangeError("Jar volume must be a positive finite number");
  }
  const usable = jar ? brim * (1 - headspace) : null;

  const items = recipe.ingredients.map(src => {
    const r = resolveRow(src, cat, choices);
    const meta = { role: src.role, stage: src.stage, optional: src.optional, measure: src.measure };
    const step = meta.measure === "taste" ? null : countStep(r.unit, cat[r.id]);
    return { r, meta, step, finish: src.stage === "finish", kind: cat[r.id]?.kind };
  });

  // Each limit: the rows it counts (upper end of ranges) and its room.
  const LIMITS = [
    ["infuse", i => !i.finish, usable],
    ["finish", i => i.finish || i.kind !== "solid", brim],
    ["solids", i => !i.finish && i.kind === "solid", usable == null ? null : PACKING * usable],
  ];
  const hiMl = (i, qty) => volumeOf({ ...i.r, measure: i.meta.measure }, cat, upper(qty));

  let k = 1, limit = "as-written";
  if (jar) {
    let best = Infinity;
    for (const [name, counts, room] of LIMITS) {
      const occ = items.filter(counts).reduce((s, i) => s + hiMl(i, i.r.qty), 0);
      if (occ && room / occ < best) { best = room / occ; limit = name; }
    }
    if (Number.isFinite(best)) k = best; else limit = "as-written";
  }

  // Counted rows are shown rounded to their step (units.mjs). The other rows then
  // shrink, if needed, so every limit holds with the rounded counts; when the
  // nearest counts alone leave no room, they are rounded down instead.
  const counted = (down, kk) => new Map(items.filter(i => i.step)
    .map(i => [i, mapQty(i.r.qty, v => roundTo(v * kk, i.step, down))]));
  let fixed = counted(false, k), kOther = k;
  if (jar) {
    const fit = map => {
      let kk = k, by = null;
      for (const [name, counts, room] of LIMITS) {
        const rows = items.filter(counts);
        const c = rows.filter(i => i.step).reduce((s, i) => s + hiMl(i, map.get(i)), 0);
        const o = rows.filter(i => !i.step).reduce((s, i) => s + hiMl(i, i.r.qty), 0);
        const v = o ? (room - c) / o : (c <= room + 1e-9 ? Infinity : -Infinity);
        if (v < kk) { kk = v; by = name; }
      }
      return { kk, by };
    };
    let f = fit(fixed);
    if (!(f.kk > 0)) { fixed = counted(true, k); f = fit(fixed); }
    if (f.kk > 0 && f.kk < k) { kOther = f.kk; limit = f.by; }
  }

  const rows = items.map(i => ({
    ...i.r,
    qty: i.meta.measure === "taste" ? i.r.qty : i.step ? fixed.get(i) : mapQty(i.r.qty, v => v * kOther),
    ...Object.fromEntries(Object.entries(i.meta).filter(([, v]) => v !== undefined)),
  }));
  const vol = (row, end) => volumeOf(row, cat, end(row.qty));
  const live = rows.map((row, n) => ({ row, i: items[n] })).filter(({ row }) => row.measure !== "taste");
  const sum = (pick, end) => live.filter(({ i }) => pick(i)).reduce((s, { row }) => s + vol(row, end), 0);
  const base = rows.find(row => row.role === "base");
  const hasFinish = items.some(i => i.finish);
  return {
    k: kOther, limit,
    usableMl: usable,
    rows,
    liquorMl: base ? upper(base.qty) : 0,
    finishedMl: hasFinish ? [sum(LIMITS[1][1], lower), sum(LIMITS[1][1], upper)] : null,
    solidsShare: usable ? sum(LIMITS[2][1], upper) / usable : 0,
  };
}
