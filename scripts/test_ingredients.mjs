import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cat = JSON.parse(readFileSync(new URL("../site/ingredients.json", import.meta.url), "utf8"));
const ids = Object.keys(cat);
const KINDS = ["liquid", "dissolves", "solid"];
const MEASURES = ["weight", "volume", "count", "taste"];
const US = ["weight", "weight+cups", "cups", "spoons", "count"];

test("every entry has emoji, kind, measure, us and both names", () => {
  assert.ok(ids.length > 60);
  for (const id of ids) {
    const e = cat[id];
    assert.ok(e.emoji, id + " emoji");
    assert.equal(typeof e.svg, "boolean", id + " svg");
    assert.equal(typeof e.vegan, "boolean", id + " vegan");
    assert.ok(KINDS.includes(e.kind), id + " kind");
    assert.ok(MEASURES.includes(e.measure), id + " measure");
    assert.ok(US.includes(e.us), id + " us");
    assert.ok(e.name.en.one && e.name.en.other, id + " en name");
    for (const k of ["nom", "gen", "acc", "ins"]) assert.ok(e.name.ru[k], id + " ru " + k);
    const plural = ["one", "few", "many"].filter(k => e.name.ru[k]);
    assert.ok(plural.length === 0 || plural.length === 3, id + " ru plural forms");
    if (e.measure === "count") assert.equal(plural.length, 3, id + " countable needs ru plural");
  }
});

test("weights and volumes the display mode needs exist", () => {
  const positive = v => Number.isFinite(v) && v > 0;
  for (const id of ids) {
    const e = cat[id];
    const formsHaveCup = e.forms && Object.values(e.forms).every(f => positive(f.gPerCup));
    if (e.us === "weight+cups") assert.ok(positive(e.gPerCup) || formsHaveCup, id + " gPerCup");
    if (e.us === "cups") assert.ok(positive(e.gPerCup), id + " gPerCup");
    if (e.measure === "count") assert.ok(positive(e.gPerPiece), id + " gPerPiece");
    if (e.kind === "solid" || e.kind === "dissolves") assert.ok(positive(e.mlPerG), id + " mlPerG");
    if (e.countStep !== undefined) assert.ok(positive(e.countStep), id + " countStep");
  }
});

test("alts point to existing ids, factors are positive finite numbers, notes in both languages", () => {
  for (const id of ids) {
    for (const a of cat[id].alts ?? []) {
      assert.ok(cat[a.to], `${id} -> ${a.to}`);
      assert.ok(Number.isFinite(a.factor) && a.factor > 0, `${id} -> ${a.to} factor`);
      assert.ok(a.note?.ru && a.note?.en, `${id} -> ${a.to} note`);
      if (a.prep) assert.ok(a.prep.ru && a.prep.en, `${id} -> ${a.to} prep`);
    }
  }
});

test("only honey is non-vegan", () => {
  assert.deepEqual(Object.keys(cat).filter(k => !cat[k].vegan), ["honey"]);
});

test("honey substitutes", () => {
  assert.deepEqual(cat.honey.alts.map(a => [a.to, a.factor]),
    [["agave-syrup", 1], ["maple-syrup", 1.4], ["sugar", 0.9]]);
});

test("frozen forms", () => {
  const frozen = ids.filter(k => cat[k].forms?.frozen).sort();
  assert.deepEqual(frozen, ["blackberry", "blackcurrant", "blueberry", "cranberry",
    "raspberry", "sour-cherry", "strawberry", "sweet-cherry"]);
  for (const id of frozen) assert.equal(cat[id].forms.fresh.default, true, id + " fresh default");
});

test("substitute table", () => {
  const pairs = id => cat[id].alts.map(a => [a.to, a.factor, a.unit ?? null]);
  assert.deepEqual(pairs("sugar"), [["cane-sugar", 1, null], ["brown-sugar", 1, null], ["beet-sugar", 1, null]]);
  assert.deepEqual(pairs("lemon-juice"), [["bottled-lemon-juice", 1, null], ["citric-acid", 0.05, "g"]]);
  assert.deepEqual(pairs("ginger"), [["dried-ginger", 0.25, null]]);
  assert.deepEqual(pairs("vanilla-pod"), [["vanilla-extract", 1, "tbsp"], ["vanilla-paste", 1, "tbsp"]]);
  assert.deepEqual(pairs("apricot"), [["dried-apricot", 1 / 3, null]]);
  assert.deepEqual(pairs("earl-grey-tea"), [["tea-bag", 0.5, "pc"]]);
  assert.deepEqual(pairs("sour-cherry"), [["sweet-cherry", 1, null]]);
  // Per fruit: a fifth of that fruit's fresh zest weight, so a lime gives less peel than a grapefruit.
  for (const z of ["lemon-zest", "lime-zest", "orange-zest", "grapefruit-zest"])
    assert.deepEqual(pairs(z), [["dried-citrus-peel", 0.2, null],
      ["dried-citrus-peel", Math.round(cat[z].gPerFruit * 0.2 * 10) / 10, "g"]]);
  // Mint is counted in leaves: the factor is grams of dried mint per leaf (fresh : dried ≈ 5.5 : 1 by weight).
  assert.deepEqual(pairs("mint"), [["dried-herbs", 0.027, "g"]]);
  assert.ok(Math.abs(cat.mint.gPerPiece / 0.027 - 5.5) < 0.2);
  assert.deepEqual(cat.basil.alts.map(a => a.factor), [1 / 9]);
});

test("beet sugar uses the standard Russian term «свекловичный» in every case", () => {
  assert.deepEqual(cat["beet-sugar"].name.ru, {
    nom: "свекловичный сахар", gen: "свекловичного сахара", acc: "свекловичный сахар", ins: "свекловичным сахаром",
  });
});
