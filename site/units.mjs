// Units, rounding and number formatting for the infusion calculator.
// Pure module: no DOM, no fetch. Amounts arrive in metric (g, ml) or as
// spoon/count units and are shown in the chosen system.
export const SYSTEMS = Object.freeze(["metric", "us", "cups"]);

const U = (ru, en) => Object.freeze({
  ru: Object.freeze({one: ru[0], few: ru[1], many: ru[2]}),
  en: Object.freeze({one: en[0], other: en[1]}),
});
export const UNITS = Object.freeze({
  g: U(["г", "г", "г"], ["g", "g"]),
  ml: U(["мл", "мл", "мл"], ["ml", "ml"]),
  tsp: U(["ч. л.", "ч. л.", "ч. л."], ["tsp", "tsp"]),
  tbsp: U(["ст. л.", "ст. л.", "ст. л."], ["tbsp", "tbsp"]),
  pc: U(["шт.", "шт.", "шт."], ["pc", "pcs"]),
  pod: U(["стручок", "стручка", "стручков"], ["pod", "pods"]),
  stick: U(["палочка", "палочки", "палочек"], ["stick", "sticks"]),
  strip: U(["полоска", "полоски", "полосок"], ["strip", "strips"]),
  leaf: U(["лист", "листа", "листьев"], ["leaf", "leaves"]),
  sprig: U(["веточка", "веточки", "веточек"], ["sprig", "sprigs"]),
  pinch: U(["щепотка", "щепотки", "щепоток"], ["pinch", "pinches"]),
});
// Extra names for the US/cups systems (not catalogue units).
const EXTRA = {
  cup: U(["чашка", "чашки", "чашек"], ["cup", "cups"]),
  oz: U(["унц.", "унц.", "унц."], ["oz", "oz"]),
  lb: U(["фунт", "фунта", "фунтов"], ["lb", "lb"]),
  floz: U(["жидк. унц.", "жидк. унц.", "жидк. унц."], ["fl oz", "fl oz"]),
};
// Rounding step of countable units; `ing.countStep` overrides it (e.g. whole spice = 1).
const COUNT_STEPS = {pc: 0.5, pod: 0.25, stick: 0.5, leaf: 1, sprig: 0.5, strip: 1, pinch: 1};

const CUP_ML = 236.6, TSP_ML = 4.93, FLOZ_ML = 29.57, OZ_G = 28.3495;
const CUP_TSP = CUP_ML / TSP_ML;

export function pluralRu(n) {
  if (!Number.isInteger(n)) return "few";
  const m100 = n % 100, m10 = n % 10;
  if (m100 >= 11 && m100 <= 14) return "many";
  if (m10 === 1) return "one";
  if (m10 >= 2 && m10 <= 4) return "few";
  return "many";
}
export function formatNumber(n, lang = "en") {
  return new Intl.NumberFormat(lang === "ru" ? "ru-RU" : "en-US",
    {maximumFractionDigits: 2, useGrouping: false}).format(n);
}
export function roundCount(n, step) {
  return Math.max(step, Math.round(n / step) * step);
}

const GLYPHS = {3: "⅛", 6: "¼", 8: "⅓", 9: "⅜", 12: "½", 15: "⅝", 16: "⅔", 18: "¾", 21: "⅞"};
function fraction(n, lang) {
  let whole = Math.floor(n + 1e-9);
  const k = Math.round((n - whole) * 24);
  if (k === 24) return String(whole + 1);
  if (k === 0) return String(whole);
  const glyph = GLYPHS[k];
  if (!glyph) return formatNumber(Math.round(n * 100) / 100, lang);
  return (whole ? String(whole) : "") + glyph;
}
const SPOON_FRACS = [0, 1 / 8, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
function roundSpoon(n) {
  if (n >= 10) return Math.round(n);
  const whole = Math.floor(n);
  let best = SPOON_FRACS[0];
  for (const f of SPOON_FRACS) if (Math.abs(n - whole - f) < Math.abs(n - whole - best) - 1e-12) best = f;
  return Math.max(1 / 8, whole + best);
}
const grid = (n, step) => Math.round(n / step) * step;

function unitName(key, n, lang, table = UNITS) {
  const names = table[key][lang];
  if (lang === "ru") return names[pluralRu(n)];
  return n > 1 ? names.other : names.one;
}
const piece = (key, n, lang, num, table) => ({key, num, unit: unitName(key, n, lang, table)});
const text = p => (p.unit ? p.num + " " + p.unit : p.num);

function metricPiece(v, unit, lang, liquor) {
  let r;
  if (liquor) r = grid(v, 10);
  else if (v < 10) r = Math.round(v * 10) / 10;
  else if (v < 100) r = Math.round(v);
  else r = grid(v, 5);
  return {key: unit, num: formatNumber(r, lang), unit: UNITS[unit][lang].one};
}
function cupPiece(cups, lang, step) {
  const r = Math.max(step, grid(cups, step));
  return piece("cup", r, lang, fraction(r, lang), EXTRA);
}
function spoonPiece(tsp, lang) {
  const tbsp = tsp / 3;
  if (grid(tsp, 0.25) >= 3) {
    const r = Math.max(0.5, grid(tbsp, 0.5));
    return piece("tbsp", r, lang, fraction(r, lang));
  }
  const r = Math.max(1 / 8, grid(tsp, 0.25));
  return piece("tsp", r, lang, fraction(r, lang));
}
function weightPiece(g, lang) {
  const oz = Math.max(0.25, Math.round(g / OZ_G * 4) / 4);
  if (oz < 16) return piece("oz", oz, lang, fraction(oz, lang), EXTRA);
  const lb = Math.floor(oz / 16), rest = oz - lb * 16;
  if (rest === 0) return piece("lb", lb, lang, String(lb), EXTRA);
  return {key: "lb+oz", num: `${lb} ${unitName("lb", lb, lang, EXTRA)} ${fraction(rest, lang)}`,
    unit: unitName("oz", rest, lang, EXTRA)};
}
function flozPiece(ml, lang) {
  const r = Math.max(1, Math.round(ml / FLOZ_ML));
  return piece("floz", r, lang, String(r), EXTRA);
}

// Returns {main, tail?} where tail = {pre, piece}.
function render(v, unit, ing, form, role, system, lang) {
  const gPerCup = ing.forms?.[form]?.gPerCup ?? ing.gPerCup;
  const gPerTsp = ing.forms?.[form]?.gPerTsp ?? ing.gPerTsp;
  const liquor = ing.kind === "liquid" && role === "base";
  const metric = () => ({main: metricPiece(v, unit, lang, liquor && unit === "ml")});
  if (unit === "tsp" || unit === "tbsp") {
    const r = roundSpoon(v);
    return {main: piece(unit, r, lang, fraction(r, lang))};
  }
  if (COUNT_STEPS[unit]) {
    const r = roundCount(v, ing.countStep ?? COUNT_STEPS[unit]);
    return {main: piece(unit, r, lang, fraction(r, lang))};
  }
  if (system === "metric" || (unit !== "g" && unit !== "ml")) return metric();

  // Volume of the amount, when it can be known.
  let cups = null, tsp = null;
  if (unit === "ml") { cups = v / CUP_ML; tsp = v / TSP_ML; }
  else {
    if (gPerCup) cups = v / gPerCup;
    if (gPerTsp) tsp = v / gPerTsp;
    if (cups === null && tsp !== null) cups = tsp / CUP_TSP;
    if (tsp === null && cups !== null) tsp = cups * CUP_TSP;
  }
  const volume = () => (cups >= 0.25
    ? cupPiece(cups, lang, 1 / 8) : spoonPiece(tsp, lang));
  const us = ing.us ?? "weight";

  if (system === "cups") return cups === null ? metric() : {main: volume()};
  // system === "us"
  if (us === "cups") {
    return cups === null ? metric() : {main: volume(), tail: {pre: "", piece: metricPiece(v, unit, lang, liquor && unit === "ml")}};
  }
  if (us === "spoons") return tsp === null ? metric() : {main: spoonPiece(tsp, lang)};
  if (us === "weight" || us === "weight+cups") {
    if (unit === "ml") {
      if (v / FLOZ_ML < 1) return {main: spoonPiece(tsp, lang)};
      return {main: flozPiece(v, lang), tail: {pre: "", piece: metricPiece(v, "ml", lang, liquor)}};
    }
    const main = weightPiece(v, lang);
    return us === "weight+cups" && gPerCup
      ? {main, tail: {pre: "≈ ", piece: cupPiece(v / gPerCup, lang, 1 / 4)}} : {main};
  }
  return metric();
}

function combine(lo, hi) {
  if (text(lo) === text(hi)) return text(hi);
  if (lo.key === hi.key && !/\s/.test(lo.num) && !/\s/.test(hi.num)) return `${lo.num}–${hi.num} ${hi.unit}`;
  return `${text(lo)}–${text(hi)}`;
}

export function formatAmount({qty, unit, ing = {}, form, role, system = "metric", lang = "en"}) {
  const [lo, hi] = Array.isArray(qty) ? qty : [qty, qty];
  const a = render(lo, unit, ing, form, role, system, lang);
  const b = render(hi, unit, ing, form, role, system, lang);
  let out = combine(a.main, b.main);
  if (a.tail && b.tail) out += ` (${a.tail.pre}${combine(a.tail.piece, b.tail.piece)})`;
  return out;
}

// split = {size (ml), count, rem (ml)} from bottleSplit(), or null.
export function formatBottles(split, lang = "en") {
  if (!split) return "";
  const l = formatNumber(split.size / 1000, lang);
  const litre = lang === "ru" ? "л" : "L", ml = lang === "ru" ? "мл" : "ml";
  let out = split.count > 1 ? `${split.count} × ${l} ${litre}` : `${l} ${litre}`;
  if (split.rem > 0) out += ` + ${formatNumber(split.rem, lang)} ${ml}`;
  return out;
}
