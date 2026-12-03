// Base recipes use 500 ml of 40% liquor. Keep percentages and non-numeric
// seasonings intact; scale every explicit amount, including alternatives.
export const BASE_ML = 500;
export const MIN_ML = 100;
export const MAX_ML = 2000;
export const STEP_ML = 50;
export function normalizeVolume(value) {
  if (value === null || value === undefined || String(value).trim() === "") return BASE_ML;
  const n = Number(value);
  if (!Number.isFinite(n)) return BASE_ML;
  return Math.min(MAX_ML, Math.max(MIN_ML, Math.round(n / STEP_ML) * STEP_ML));
}
const fractions = {"¼":.25,"½":.5,"¾":.75,"⅓":1/3,"⅔":2/3};
const amount = /\d+(?:[.,]\d+)?|[¼½¾⅓⅔]/g;
export function scaleIngredient(ingredient, ml, lang = "en") {
  const volume = normalizeVolume(ml);
  if (volume === BASE_ML) return ingredient;
  const number = new Intl.NumberFormat(lang === "ru" ? "ru-RU" : "en-US",
    {maximumFractionDigits:2,useGrouping:false});
  return ingredient.replace(amount, (token, offset, source) => {
    if (/^\s*%/.test(source.slice(offset + token.length))) return token;
    return number.format((fractions[token] ?? Number(token.replace(",", "."))) * volume / BASE_ML);
  });
}
