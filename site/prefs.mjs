// Calculator preferences: localStorage plus shareable URL parameters.
// Pure module: storage and the search string are passed in, nothing global is touched.
// Precedence is URL > stored > defaults; unknown or malformed values are ignored.
import {SYSTEMS} from "./units.mjs";

export const DEFAULTS = Object.freeze({units: "metric", jar: "ball-wm-64", headspace: 5});
const KEY = "infusion-prefs";
const DEFAULT_CUSTOM_ML = 1000;
const MIN_ML = 100, MAX_ML = 10000, MAX_HEAD = 30;
const ID = /^[a-z0-9-]+$/;
const FORMS = ["fresh", "frozen"];
const LEGACY = ["ml", "vegan", "vopts"];
const OWNED = ["jar", "head", "units", "alt", "form"];

const num = (v) => (typeof v === "string" && v.trim() === "") || v == null ? NaN : Number(v);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const normMl = (v) => { const n = num(v); return Number.isFinite(n) ? clamp(Math.round(n), MIN_ML, MAX_ML) : undefined; };
const normHead = (v) => { const n = num(v); return Number.isFinite(n) ? clamp(Math.round(n), 0, MAX_HEAD) : undefined; };
const normUnits = (v) => (SYSTEMS.includes(v) ? v : undefined);
const normJar = (v, jarIds) => (v === "recipe" || v === "custom" || jarIds.includes(v) ? v : undefined);

// `a:b,c:d` -> {a:"b", c:"d"}; keeps only syntactically valid pairs.
function pairs(text, okValue) {
  const out = {};
  for (const part of String(text ?? "").split(",")) {
    const [k, v, ...rest] = part.split(":");
    if (rest.length || !ID.test(k ?? "") || !okValue(v ?? "")) continue;
    out[k] = v;
  }
  return out;
}
const cleanMap = (obj, okValue) => {
  const out = {};
  if (obj && typeof obj === "object" && !Array.isArray(obj))
    for (const [k, v] of Object.entries(obj)) if (ID.test(k) && typeof v === "string" && okValue(v)) out[k] = v;
  return out;
};
const isId = (v) => ID.test(v);
const isForm = (v) => FORMS.includes(v);

function readStored(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    return data && typeof data === "object" && !Array.isArray(data) && data.v === 1 ? data : null;
  } catch { return null; }
}

export function loadPrefs(storage, search, jarIds, slug) {
  const stored = readStored(storage) ?? {};
  const url = new URLSearchParams(search ?? "");
  const ids = Array.isArray(jarIds) ? jarIds : [];

  let jar, customMl;
  const urlJar = url.get("jar");
  if (urlJar != null && urlJar.startsWith("custom:")) {
    customMl = normMl(urlJar.slice(7));
    if (customMl !== undefined) jar = "custom";
  } else if (urlJar != null) jar = normJar(urlJar, ids);
  jar ??= normJar(stored.jar, ids) ?? DEFAULTS.jar;
  customMl ??= normMl(stored.customMl) ?? DEFAULT_CUSTOM_ML;

  const choices = {alts: {}, forms: {}};
  if (typeof slug === "string" && ID.test(slug)) {
    const rec = Object.hasOwn(stored.recipes ?? {}, slug) ? stored.recipes[slug] : null;
    choices.alts = cleanMap(rec?.alts, isId);
    choices.forms = cleanMap(rec?.forms, isForm);
    if (url.has("alt")) choices.alts = pairs(url.get("alt"), isId);
    if (url.has("form")) choices.forms = pairs(url.get("form"), isForm);
  }
  return {
    units: normUnits(url.get("units")) ?? normUnits(stored.units) ?? DEFAULTS.units,
    jar,
    customMl,
    headspace: normHead(url.get("head")) ?? normHead(stored.headspace) ?? DEFAULTS.headspace,
    choices,
  };
}

export function savePrefs(storage, prefs, slug) {
  try {
    const old = readStored(storage);
    const recipes = {};
    for (const [k, v] of Object.entries(old?.recipes ?? {}))
      if (ID.test(k)) recipes[k] = {alts: cleanMap(v?.alts, isId), forms: cleanMap(v?.forms, isForm)};
    if (typeof slug === "string" && ID.test(slug)) {
      const alts = cleanMap(prefs.choices?.alts, isId), forms = cleanMap(prefs.choices?.forms, isForm);
      if (Object.keys(alts).length || Object.keys(forms).length) recipes[slug] = {alts, forms};
      else delete recipes[slug];
    }
    storage.setItem(KEY, JSON.stringify({
      v: 1,
      units: normUnits(prefs.units) ?? DEFAULTS.units,
      jar: typeof prefs.jar === "string" ? prefs.jar : DEFAULTS.jar,
      customMl: normMl(prefs.customMl) ?? DEFAULT_CUSTOM_ML,
      headspace: normHead(prefs.headspace) ?? DEFAULTS.headspace,
      recipes,
    }));
  } catch { /* private mode or quota: stay silent, defaults apply next time */ }
}

const join = (map) => Object.entries(map).map(([k, v]) => `${k}:${v}`).join(",");

// Returns a `location.search`-style string: "" or "?a=b&...". `current` is the present search string.
export function prefsToSearch(prefs, current) {
  const out = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(current ?? ""))
    if (!OWNED.includes(k) && !LEGACY.includes(k)) out.append(k, v);
  if (prefs.jar === "custom") out.set("jar", `custom:${normMl(prefs.customMl) ?? DEFAULT_CUSTOM_ML}`);
  else if (prefs.jar !== DEFAULTS.jar) out.set("jar", prefs.jar);
  if (prefs.headspace !== DEFAULTS.headspace) out.set("head", String(prefs.headspace));
  if (prefs.units !== DEFAULTS.units) out.set("units", prefs.units);
  const alt = join(prefs.choices?.alts ?? {}), form = join(prefs.choices?.forms ?? {});
  if (alt) out.set("alt", alt);
  if (form) out.set("form", form);
  const s = out.toString().replace(/%3A/g, ":").replace(/%2C/g, ",");
  return s ? `?${s}` : "";
}
