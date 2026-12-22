import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bitterHint } from "../site/bitter.mjs";
import { resolveRow } from "../site/subs.mjs";

const load = f => JSON.parse(readFileSync(new URL("../site/" + f, import.meta.url), "utf8"));
const cat = load("ingredients.json");
const recipes = load("recipes.json");
const infusions = recipes.filter(r => !r.type);
const both = (v, what) => { for (const lang of ["ru", "en"]) assert.ok(typeof v?.[lang] === "string" && v[lang].trim(), `${what} ${lang}`); };

// The longest traditional time in days: "10–14 days", "2–3 weeks", "1.5–2 hours", "1–3 days in the refrigerator".
function longestDays(text) {
  const m = text.match(/([\d.]+)\s*(hour|day|week|month)/);
  assert.ok(m, "unreadable infusion time: " + text);
  return Number(m[1]) * {hour: 1 / 24, day: 1, week: 7, month: 30}[m[2]];
}

test("every ingredient says whether it can turn bitter", () => {
  for (const [id, e] of Object.entries(cat)) {
    assert.ok("bitter" in e, `${id}: add "bitter" (false, or cause/when/why); see docs/adding-recipes.md, "Bitterness"`);
    if (e.bitter === false) continue;
    assert.ok(["time", "prep"].includes(e.bitter.cause), id + " cause");
    both(e.bitter.when, id + " when");
    both(e.bitter.why, id + " why");
    if (e.bitter.cause === "time") assert.ok(e.bitter.days > 0, id + " days");
    else assert.ok(!("days" in e.bitter), id + ": only time-caused bitterness has days");
  }
});

test("a recipe that infuses past an ingredient's limit words its own hint", () => {
  for (const r of infusions) for (const row of r.ingredients) {
    const b = cat[row.id].bitter;
    if (!b || b.cause !== "time" || row.stage === "finish" || row.bitter) continue;
    assert.ok(longestDays(r.regular.en) <= b.days,
      `${r.slug}: ${row.id} turns bitter after ${b.days} days but the recipe runs ${r.regular.en}; add "bitter" to the row`);
  }
});

test("row hints are bilingual and sit on ingredients that can turn bitter", () => {
  for (const r of recipes) for (const row of r.ingredients) {
    if (!("bitter" in row)) continue;
    both(row.bitter, `${r.slug} ${row.id}`);
    assert.ok(cat[row.id]?.bitter, `${r.slug} ${row.id}: the ingredient itself has no bitter hint`);
  }
});

test("the hint follows the row, its stage and the chosen substitute", () => {
  const hint = (row, choices = {}) => bitterHint(row, resolveRow(row, cat, choices), cat);
  const own = {ru: "своё", en: "own"};
  const zest = {id: "lemon-zest", qty: 1, unit: "pc", bitter: own};
  assert.deepEqual([hint(zest).when, hint(zest).ownTiming], [own, true]);
  const dried = hint(zest, {alts: {"lemon-zest": "dried-citrus-peel"}});
  assert.deepEqual([dried.when, dried.ownTiming], [cat["dried-citrus-peel"].bitter.when, false]);
  assert.equal(hint({id: "sugar", qty: 50, unit: "g"}), null);
  assert.equal(hint({id: "clove", qty: 1, unit: "pc", stage: "finish"}), null);
  assert.equal(hint({id: "caramelized-sugar", qty: 30, unit: "g", stage: "finish"}).cause, "prep");
  assert.equal(bitterHint({text: own}, {id: undefined}, cat), null);
});
