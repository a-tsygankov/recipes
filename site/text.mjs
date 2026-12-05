// Text for ingredient rows and preparation steps. Pure module.
import { formatAmount, pluralRu } from "./units.mjs";
import { resolveRow } from "./subs.mjs";

// Units that count whole things; the ingredient's own name already says what is counted.
const COUNT_UNITS = ["pc", "pod", "stick", "strip", "leaf", "sprig"];
const GLYPH = /[⅛¼⅓⅜½⅝⅔¾⅞]/;
const UNIT_TAIL = /\s+(?:шт\.|pcs?|стручк\S+|pods?|палочк\S+|sticks?|полоск\S+|strips?|лист\S*|leaf|leaves|веточк\S+|sprigs?)$/;

// The number the reader sees at the top end of a rendered amount.
function shownNumber(text) {
  const last = text.split("–").pop();
  if (GLYPH.test(last)) return 0.5;
  const m = last.match(/\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(",", ".")) : 1;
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
      if (lang === "ru") return f[{one: 0, few: 1, many: 2}[pluralRu(n)]] ?? f[f.length - 1];
      return n > 1 ? (f[1] ?? f[0]) : f[0];
    });
}

export function rowLabel(resolved, row, cat, {lang = "en", system = "metric"} = {}) {
  const ing = cat[resolved.id] ?? {};
  const full = formatAmount({qty: resolved.qty, unit: resolved.unit, ing, form: resolved.form,
    role: row.role, system, lang});
  const countedByUnit = ing.measure === "count" && COUNT_UNITS.includes(resolved.unit);
  const num = countedByUnit ? full.replace(UNIT_TAIL, "") : full;
  const n = shownNumber(num);
  const template = row.text?.[lang];
  if (!resolved.alt && template) return fill(template, full, num, n, lang);
  return defaultLabel(resolved.id, countedByUnit ? num : full, n, cat, lang);
}

// Replaces {<sourceId>:<case>} (ru: nom|gen|acc|ins; en: one|other) with the
// name of the chosen substitute, or of the ingredient itself.
export function prepText(recipe, cat, choices, lang) {
  const src = recipe.prep?.[lang] ?? "";
  return src.replace(/\{([a-z0-9-]+):([a-z]+)\}/g, (whole, id, kase) => {
    if (!cat[id]) return whole;
    const row = recipe.ingredients?.find(r => r.id === id) ?? {id};
    const to = resolveRow(row, cat, choices).id;
    const names = cat[to].name[lang];
    return names[kase] ?? names.nom ?? names.one ?? whole;
  });
}
