// Text for ingredient rows and preparation steps. Pure module.
import { formatAmount, pluralRu, UNITS } from "./units.mjs";
import { resolveRow, rowAlternatives } from "./subs.mjs";

// Units that count whole things; the ingredient's own name already says what is counted.
const COUNT_UNITS = ["pc", "pod", "stick", "strip", "leaf", "sprig"];
const OPTIONAL = {ru: "(по желанию)", en: "(optional)"};
const GLYPH = {"⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "⅜": 3 / 8, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8};
// Every spelling of every count unit, so the unit can be cut off whatever its number form.
const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const UNIT_TAIL = new RegExp("\\s+(?:" + [...new Set(COUNT_UNITS.flatMap(u =>
  [...Object.values(UNITS[u].ru), ...Object.values(UNITS[u].en)]))]
  .sort((a, b) => b.length - a.length).map(esc).join("|") + ")$");

// The number the reader sees at the top end of a rendered amount ("1½" -> 1.5).
function shownNumber(text) {
  const last = text.split("–").pop().trim();
  const m = last.match(/^(\d+(?:[.,]\d+)?)?([⅛¼⅓⅜½⅝⅔¾⅞])?/);
  const whole = m && m[1] ? parseFloat(m[1].replace(",", ".")) : 0;
  const n = whole + (m && m[2] ? GLYPH[m[2]] : 0);
  return n || 1;
}

function nameFor(ing, lang, n) {
  const names = ing.name[lang];
  if (lang === "ru") return names[pluralRu(n)] ?? names.gen;
  return n > 1 ? names.other : names.one;
}

// qtyText: the amount as shown ("15 г", or "3–4" for counted things); n: the number it agrees with.
export function defaultLabel(id, qtyText, n, cat, lang) {
  const ing = cat[id];
  if (!ing) return qtyText;
  const counted = ing.measure === "count" && !/\s/.test(qtyText);
  if (lang === "ru") return `${qtyText} ${counted ? nameFor(ing, "ru", n) : ing.name.ru.gen}`;
  return `${qtyText} ${nameFor(ing, "en", n)}`;
}

function fill(template, q, num, n, lang) {
  return template
    .replace(/\{q\}/g, q)
    .replace(/\{n\}/g, num)
    .replace(/\{pl:([^}]*)\}/g, (_, forms) => {
      const f = forms.split("|");
      // ru: one|few|many, plus an optional fourth form for fractions (genitive
      // singular: «½ небольшого чили», where "few" would give «небольших»).
      if (lang === "ru") {
        if (f.length > 3 && !Number.isInteger(n)) return f[3];
        return f[{one: 0, few: 1, many: 2}[pluralRu(n)]] ?? f[f.length - 1];
      }
      return n > 1 ? (f[1] ?? f[0]) : f[0];
    });
}

// A row may have no catalogue id (imported dishes: "{q} chicken thighs"); it keeps its own
// template, its counted units read as plain numbers ({n}), and a row without qty is text only.
export function rowLabel(resolved, row, cat, {lang = "en", system = "metric"} = {}) {
  const ing = cat[resolved.id] ?? {};
  if (resolved.qty == null) {
    const own = row.text?.[lang] ?? row.text?.en ?? "";
    return own.replace(/\{[qn]\}\s*/g, "").trim();
  }
  const full = formatAmount({qty: resolved.qty, unit: resolved.unit, ing, form: resolved.form,
    role: row.role, system, lang});
  const countedByUnit = (ing.measure === "count" || !cat[resolved.id]) && COUNT_UNITS.includes(resolved.unit);
  const num = countedByUnit ? full.replace(UNIT_TAIL, "") : full;
  const n = shownNumber(num);
  // A substitute may bring its own template ("{q} pitted sweet cherries"); otherwise it drops the row's.
  const template = resolved.alt ? resolved.text?.[lang] : row.text?.[lang];
  if (template) return fill(template, full, num, n, lang);
  const text = defaultLabel(resolved.id, countedByUnit ? num : full, n, cat, lang);
  // A substitute without a template of its own drops the row's, but an optional row stays optional.
  return resolved.alt && row.optional ? `${text} ${OPTIONAL[lang] ?? OPTIONAL.en}` : text;
}

// Prep text with two kinds of parts for a row's ingredient (by its source id):
//   {<id>:<case>}  its name (ru: nom|gen|acc|ins; en: one|other), or the chosen substitute's;
//   {<id>|clause}  the clause as written, or the chosen substitute's `prep` clause
//                  (for a step that does not apply to it: "split the vanilla" -> "add the vanilla extract").
// A part that starts a sentence is capitalized.
export function prepText(recipe, cat, choices, lang) {
  const src = recipe.prep?.[lang] ?? "";
  return src.replace(/\{([a-z0-9-]+)(?::([a-z]+)|\|([^{}]*))\}/g, (whole, id, kase, clause, at) => {
    if (!cat[id]) return whole;
    const row = recipe.ingredients?.find(r => r.id === id) ?? {id};
    const resolved = resolveRow(row, cat, choices);
    let out;
    if (clause !== undefined) {
      const alt = resolved.alt && rowAlternatives(row, cat).find(a => a.to === resolved.alt);
      out = alt?.prep?.[lang] ?? clause;
    } else {
      const names = cat[resolved.id].name[lang];
      out = names[kase] ?? names.nom ?? names.one ?? whole;
    }
    return /^\s*$|[.!?]\s*$/.test(src.slice(0, at)) ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
}
