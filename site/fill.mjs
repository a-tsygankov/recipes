// Jar fill: how much of a recipe fits a jar. Pure module: no DOM, no fetch.
// Formula: spec "Calculation" (docs/superpowers/specs/2026-12-04-jar-calculator-design.md).
import { resolveRow } from "./subs.mjs";
import { profileVolume } from "./jar.mjs";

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

export function computeBatch({ recipe, cat, jar, headspace = 0.05, choices = {} }) {
  const brim = jar ? profileVolume(jar.profile) : null;
  if (jar && !(Number.isFinite(brim) && brim > 0)) {
    throw new RangeError("Jar volume must be a positive finite number");
  }
  const usable = jar ? brim * (1 - headspace) : null;

  const items = recipe.ingredients.map(src => {
    const r = resolveRow(src, cat, choices);
    const meta = { role: src.role, stage: src.stage, optional: src.optional, measure: src.measure };
    return { r, meta, finish: src.stage === "finish", kind: cat[r.id]?.kind };
  });

  let occupied = 0, occupiedFinishHi = 0, occupiedFinishLo = 0, solidsTrue = 0, hasFinish = false;
  for (const { r, meta, finish, kind } of items) {
    const row = { ...r, measure: meta.measure };
    const hi = volumeOf(row, cat, upper(r.qty)), lo = volumeOf(row, cat, lower(r.qty));
    if (finish) {
      hasFinish = true;
      occupiedFinishHi += hi; occupiedFinishLo += lo;
    } else {
      occupied += hi;
      if (kind === "solid") solidsTrue += hi;
      else { occupiedFinishHi += hi; occupiedFinishLo += lo; }
    }
  }

  let k = 1, limit = "as-written";
  if (jar) {
    const terms = [
      ["infuse", occupied ? usable / occupied : null],
      ["finish", occupiedFinishHi ? brim / occupiedFinishHi : null],
      ["solids", solidsTrue ? PACKING * usable / solidsTrue : null],
    ];
    let best = Infinity;
    for (const [name, v] of terms) {
      if (v != null && v < best) { best = v; limit = name; }
    }
    if (Number.isFinite(best)) k = best; else limit = "as-written";
  }

  const rows = items.map(({ r, meta }) => ({
    ...r,
    qty: meta.measure === "taste" ? r.qty
      : Array.isArray(r.qty) ? r.qty.map(v => v * k) : r.qty * k,
    ...Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined)),
  }));
  const base = items.find(i => i.meta.role === "base");
  return {
    k, limit,
    usableMl: usable,
    rows,
    liquorMl: base ? upper(base.r.qty) * k : 0,
    finishedMl: hasFinish ? [occupiedFinishLo * k, occupiedFinishHi * k] : null,
    solidsShare: usable ? solidsTrue * k / usable : 0,
  };
}
