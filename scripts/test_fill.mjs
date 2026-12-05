import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeBatch, displacedMl, bottleSplit } from "../site/fill.mjs";
import { customJar, profileVolume } from "../site/jar.mjs";
import { rowAlternatives, resolveRow } from "../site/subs.mjs";
import { countStep, roundCount } from "../site/units.mjs";

const load = f => JSON.parse(readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8"));
const jars = load("jars.json"), cat = load("ingredients.json"), recipes = load("recipes.json");
const bySlug = s => recipes.find(r => r.slug === s);
const ball = jars.find(j => j.id === "ball-wm-64");
const infusions = recipes.filter(r => r.ingredients.some(i => i.role === "base"));

test("blueberry, limoncello and as-written reference numbers", () => {
  const b = computeBatch({ recipe: bySlug("blueberry"), cat, jar: ball, headspace: 0.05, choices: {} });
  assert.ok(Math.abs(b.liquorMl - 1110) < 15, String(b.liquorMl));
  assert.equal(b.limit, "infuse");
  const l = computeBatch({ recipe: bySlug("limoncello"), cat, jar: ball, headspace: 0.05, choices: {} });
  assert.equal(l.limit, "finish");
  assert.ok(Math.abs(l.liquorMl - 1184) < 20, String(l.liquorMl));
  assert.ok(l.finishedMl[1] <= 1956 * 1.001 && Math.abs(l.finishedMl[0] - 1763) < 25, String(l.finishedMl));
  const a = computeBatch({ recipe: bySlug("blueberry"), cat, jar: null, headspace: 0.05, choices: {} });
  assert.equal(a.k, 1);
  assert.equal(a.limit, "as-written");
  assert.equal(b.finishedMl, null);
});

test("bottleSplit picks the smallest remainder, larger size on ties", () => {
  assert.deepEqual(bottleSplit(1110), { size: 1000, count: 1, rem: 110 });
  assert.equal(bottleSplit(400), null);
  assert.deepEqual(bottleSplit(1000), { size: 1000, count: 1, rem: 0 });
  assert.deepEqual(bottleSplit(1005), { size: 1000, count: 1, rem: 0 });
});

test("displacedMl: ranges at the upper end, taste zero, per-fruit zest, spoons", () => {
  assert.equal(displacedMl({ id: "sugar", qty: [100, 180], unit: "g" }, cat), 180 * cat.sugar.mlPerG);
  assert.equal(displacedMl({ id: "sugar", qty: 1, unit: "g", measure: "taste" }, cat), 0);
  assert.equal(displacedMl({ id: "lemon-zest", qty: 5, unit: "pc" }, cat), 5 * 6 * 0.95);
  assert.equal(displacedMl({ id: "vanilla-extract", qty: 2, unit: "tsp" }, cat), 2 * 4.93);
  assert.ok(Math.abs(displacedMl({ id: "vanilla-extract", qty: 1, unit: "tbsp" }, cat) - 14.79) < 1e-9);
});

test("never overflows", () => {
  const targets = [...jars, customJar(250), customJar(5000)];
  for (const recipe of infusions) {
    const singles = [{}];
    for (const row of recipe.ingredients) {
      for (const alt of rowAlternatives(row, cat)) singles.push({ alts: { [row.id]: alt.to } });
    }
    for (const jar of targets) for (const hs of [0, 0.05, 0.3]) for (const choices of singles) {
      const tag = `${recipe.slug} ${jar.id ?? "custom"} ${hs} ${JSON.stringify(choices)}`;
      const brim = profileVolume(jar.profile), usable = brim * (1 - hs);
      const b = computeBatch({ recipe, cat, jar, headspace: hs, choices });
      const at = (rows, pick) => rows.reduce((s, r) => s + pick(r), 0);
      const vol = (r, hi) => displacedMl({ ...r, qty: hi ? r.qty : (Array.isArray(r.qty) ? r.qty[0] : r.qty) }, cat);
      const live = b.rows.filter(r => r.measure !== "taste");
      const infuse = live.filter(r => r.stage !== "finish");
      const occupied = at(infuse, r => vol(r, true));
      const solids = at(infuse.filter(r => cat[r.id].kind === "solid"), r => vol(r, true));
      const fin = at(live.filter(r => r.stage === "finish" || cat[r.id].kind !== "solid"), r => vol(r, true));
      assert.ok(occupied <= usable + 0.5, `infuse ${tag}: ${occupied} > ${usable}`);
      assert.ok(fin <= brim + 0.5, `finish ${tag}: ${fin} > ${brim}`);
      assert.ok(solids <= 0.6 * usable + 0.5, `solids ${tag}: ${solids}`);
      for (const r of live) for (const q of [].concat(r.qty)) {
        assert.ok(Number.isFinite(q) && q > 0, `qty ${tag} ${r.id}: ${q}`);
        // Counted rows come back as shown (on their step, at least one step), so the checks above use what the reader sees.
        const step = countStep(r.unit, cat[r.id]);
        if (step) assert.ok(Math.abs(roundCount(q, step) - q) < 1e-9 && q >= step, `counted ${tag} ${r.id}: ${q} step ${step}`);
      }
    }
  }
});

test("apple-cinnamon solids share in the 64 oz at 5 % is between 0.45 and 0.55", () => {
  const b = computeBatch({ recipe: bySlug("apple-cinnamon"), cat, jar: ball, headspace: 0.05, choices: {} });
  assert.ok(b.solidsShare > 0.45 && b.solidsShare < 0.55, String(b.solidsShare));
});

test("non-finite jar volume is rejected", () => {
  assert.throws(
    () => computeBatch({ recipe: bySlug("blueberry"), cat, jar: customJar(NaN), headspace: 0.05, choices: {} }),
    RangeError);
});

test("vanilla extract substitute changes the unit and still scales", () => {
  const recipe = bySlug("coffee-vanilla");
  const b = computeBatch({ recipe, cat, jar: ball, headspace: 0.05, choices: { alts: { "vanilla-pod": "vanilla-extract" } } });
  const row = b.rows.find(r => r.sourceId === "vanilla-pod");
  assert.equal(row.unit, "tbsp");
  assert.ok(Math.abs(row.qty - 0.5 * b.k) < 1e-6, `${row.qty} vs ${0.5 * b.k}`);
});

test("every infusion row and single substitute has displacement data", () => {
  for (const recipe of recipes) for (const src of recipe.ingredients) {
    const variants = [{}, ...rowAlternatives(src, cat).map(a => ({ alts: { [src.id]: a.to } }))];
    for (const choices of variants) {
      const r = resolveRow(src, cat, choices);
      const tag = `${recipe.slug} ${src.id} ${JSON.stringify(choices)}`;
      const v = displacedMl({ ...r, measure: src.measure }, cat);
      if (src.measure === "taste" || r.unit === "pinch") assert.equal(v, 0, tag);
      else assert.ok(v > 0 && Number.isFinite(v), `${tag}: ${v}`);
    }
  }
});

test("rounded piece counts never push the batch over the brim (review cases)", () => {
  const cases = [["apple-cinnamon", "ball-wm-16", 0.05], ["apple-cinnamon", "ball-rm-16", 0.05],
    ["apple-cinnamon", "ball-wm-64", 0.05], ["mandarin", "jar-05l", 0.05]];
  for (const [slug, id, hs] of cases) {
    const jar = jars.find(j => j.id === id), brim = profileVolume(jar.profile);
    const b = computeBatch({ recipe: bySlug(slug), cat, jar, headspace: hs, choices: {} });
    const infuse = b.rows.filter(r => r.measure !== "taste" && r.stage !== "finish")
      .reduce((s, r) => s + displacedMl(r, cat), 0);
    assert.ok(infuse <= brim * (1 - hs) + 0.5, `${slug} ${id}: ${infuse} > ${brim * (1 - hs)}`);
  }
});
