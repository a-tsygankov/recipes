// Base recipes use 500 ml of 40% liquor. Keep percentages and non-numeric
// seasonings intact; scale every explicit amount, including alternatives.
export const BASE_ML = 500;
export const VOLUMES = Object.freeze([250,500,750,1000,1250,1500,1750]);
export function normalizeVolume(value) {
  if (value === null || value === undefined || String(value).trim() === "") return BASE_ML;
  const n = Number(value);
  if (!Number.isFinite(n)) return BASE_ML;
  return VOLUMES.reduce((best, candidate) =>
    Math.abs(candidate-n)<Math.abs(best-n)?candidate:best, VOLUMES[0]);
}
export function volumeFromIndex(index) {
  const n=Number(index);
  if (!Number.isInteger(n)||n<0||n>=VOLUMES.length) return BASE_ML;
  return VOLUMES[n];
}
export function volumeIndex(ml) {
  return VOLUMES.indexOf(normalizeVolume(ml));
}
export function volumeLabel(ml, lang="en") {
  const volume=normalizeVolume(ml);
  return volume<1000?volume+(lang==="ru"?" мл":" ml"):
    new Intl.NumberFormat(lang==="ru"?"ru-RU":"en-US",{maximumFractionDigits:2}).format(volume/1000)+(lang==="ru"?" л":" L");
}
// Compact slider tick: litres without a unit, except on the last tick ("0,25 … 1,75 л").
export function volumeMark(ml, lang="en", withUnit=false) {
  const n=new Intl.NumberFormat(lang==="ru"?"ru-RU":"en-US",{maximumFractionDigits:2}).format(normalizeVolume(ml)/1000);
  return withUnit?n+(lang==="ru"?" л":" L"):n;
}
const fractions ={"¼":.25,"½":.5,"¾":.75,"⅓":1/3,"⅔":2/3};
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
