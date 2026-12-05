import { test } from "node:test";
import assert from "node:assert/strict";
import { SYSTEMS, UNITS, pluralRu, formatNumber, formatAmount, formatBottles, roundCount } from "../site/units.mjs";

const sugar = {kind:"dissolves", gPerCup:200, gPerTsp:4.2, us:"cups"};
const berry = {kind:"solid", forms:{fresh:{gPerCup:148}, frozen:{gPerCup:155}}, us:"weight+cups"};
const vodka = {kind:"liquid", us:"weight"};

test("systems and unit names", () => {
  assert.deepEqual(SYSTEMS, ["metric", "us", "cups"]);
  assert.deepEqual(UNITS.pod.ru, {one:"стручок", few:"стручка", many:"стручков"});
  assert.equal(UNITS.tsp.ru.one, "ч. л.");
  assert.equal(UNITS.tbsp.ru.many, "ст. л.");
  assert.equal(UNITS.g.en.other, "g");
  for (const u of ["g","ml","tsp","tbsp","pc","pod","stick","strip","leaf","sprig","pinch"]) {
    assert.ok(UNITS[u].ru.one && UNITS[u].ru.few && UNITS[u].ru.many && UNITS[u].en.one && UNITS[u].en.other, u);
  }
});

test("formatAmount: brief examples", () => {
  assert.equal(formatAmount({qty:[50,80], unit:"g", ing:sugar, system:"metric", lang:"ru"}), "50–80 г");
  assert.equal(formatAmount({qty:[3.2,3.4], unit:"g", ing:sugar, system:"metric", lang:"en"}), "3.2–3.4 g");
  assert.equal(formatAmount({qty:[2.96,3.04], unit:"g", ing:sugar, system:"metric", lang:"en"}), "3 g");
  assert.equal(formatAmount({qty:150, unit:"g", ing:sugar, system:"us", lang:"en"}), "¾ cup (150 g)");
  assert.equal(formatAmount({qty:665, unit:"g", ing:berry, form:"fresh", system:"us", lang:"en"}), "1 lb 7½ oz (≈ 4½ cups)");
  assert.equal(formatAmount({qty:665, unit:"g", ing:berry, form:"frozen", system:"cups", lang:"ru"}), "4¼ чашки");
  assert.equal(formatAmount({qty:1110, unit:"ml", ing:vodka, role:"base", system:"us", lang:"en"}), "38 fl oz (1110 ml)");
  assert.equal(formatAmount({qty:0.5, unit:"tsp", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "½ ч. л.");
});

test("formatAmount: metric rounding", () => {
  const f = (qty, extra = {}) => formatAmount({qty, unit:"g", ing:{kind:"solid"}, system:"metric", lang:"en", ...extra});
  assert.equal(f(4.04), "4 g");
  assert.equal(f(4.26), "4.3 g");
  assert.equal(f(47.4), "47 g");
  assert.equal(f(103), "105 g");
  assert.equal(f(1112), "1110 g");
  assert.equal(formatAmount({qty:4.26, unit:"g", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "4,3 г");
  assert.equal(formatAmount({qty:1114, unit:"ml", ing:vodka, role:"base", system:"metric", lang:"ru"}), "1110 мл");
  assert.equal(formatAmount({qty:1118, unit:"ml", ing:vodka, role:"base", system:"metric", lang:"en"}), "1120 ml");
});

test("formatAmount: us and cups edge cases", () => {
  assert.equal(formatAmount({qty:300, unit:"g", ing:{kind:"solid"}, system:"us", lang:"en"}), "10½ oz");
  assert.equal(formatAmount({qty:454, unit:"g", ing:{kind:"solid"}, system:"us", lang:"en"}), "1 lb");
  assert.equal(formatAmount({qty:25, unit:"g", ing:sugar, system:"us", lang:"en"}), "2 tbsp (25 g)");
  assert.equal(formatAmount({qty:3, unit:"g", ing:sugar, system:"us", lang:"en"}), "¾ tsp (3 g)");
  assert.equal(formatAmount({qty:150, unit:"g", ing:sugar, system:"cups", lang:"ru"}), "¾ чашки");
  assert.equal(formatAmount({qty:200, unit:"g", ing:sugar, system:"cups", lang:"ru"}), "1 чашка");
  assert.equal(formatAmount({qty:1000, unit:"g", ing:sugar, system:"cups", lang:"ru"}), "5 чашек");
  assert.equal(formatAmount({qty:300, unit:"g", ing:sugar, system:"cups", lang:"en"}), "1½ cups");
  assert.equal(formatAmount({qty:[150,200], unit:"g", ing:sugar, system:"us", lang:"en"}), "¾–1 cup (150–200 g)");
  assert.equal(formatAmount({qty:236.6, unit:"ml", ing:{kind:"liquid", us:"cups"}, system:"cups", lang:"en"}), "1 cup");
  // no volume conversion available: fall back to metric
  assert.equal(formatAmount({qty:50, unit:"g", ing:{kind:"solid"}, system:"cups", lang:"en"}), "50 g");
});

test("formatAmount: spoons and count units", () => {
  assert.equal(formatAmount({qty:1.5, unit:"tbsp", ing:{kind:"solid"}, system:"us", lang:"en"}), "1½ tbsp");
  assert.equal(formatAmount({qty:1/3, unit:"tsp", ing:{kind:"solid"}, system:"cups", lang:"en"}), "⅓ tsp");
  assert.equal(formatAmount({qty:1.5, unit:"pod", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "1½ стручка");
  assert.equal(formatAmount({qty:2, unit:"pod", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "2 стручка");
  assert.equal(formatAmount({qty:5, unit:"leaf", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "5 листьев");
  assert.equal(formatAmount({qty:0.1, unit:"pod", ing:{kind:"solid"}, system:"metric", lang:"en"}), "¼ pod");
  assert.equal(formatAmount({qty:2.2, unit:"stick", ing:{kind:"solid"}, system:"metric", lang:"en"}), "2 sticks");
});

test("small US weights and spoon cutoff", () => {
  const solid = {kind:"solid"};
  assert.equal(formatAmount({qty:2, unit:"g", ing:solid, system:"us", lang:"en"}), "¼ oz");
  assert.ok(!formatAmount({qty:[2,3], unit:"g", ing:solid, system:"us", lang:"ru"}).includes("0 унц."));
  assert.equal(formatAmount({qty:2.9*4.2, unit:"g", ing:{kind:"dissolves", gPerTsp:4.2, us:"spoons"}, system:"us", lang:"en"}), "1 tbsp");
  assert.equal(formatAmount({qty:2.5*4.2, unit:"g", ing:{kind:"dissolves", gPerTsp:4.2, us:"spoons"}, system:"us", lang:"en"}), "2½ tsp");
});

test("formatNumber", () => {
  assert.equal(formatNumber(1110, "ru"), "1110");
  assert.equal(formatNumber(1.5, "ru"), "1,5");
  assert.equal(formatNumber(1.5, "en"), "1.5");
  assert.equal(formatNumber(1110, "en"), "1110");
});

test("formatBottles", () => {
  assert.equal(formatBottles({size:1000, count:1, rem:110}, "ru"), "1 л + 110 мл");
  assert.equal(formatBottles({size:500, count:2, rem:110}, "ru"), "2 × 0,5 л + 110 мл");
  assert.equal(formatBottles({size:1000, count:1, rem:0}, "ru"), "1 л");
  assert.equal(formatBottles({size:1000, count:1, rem:110}, "en"), "1 L + 110 ml");
  assert.equal(formatBottles({size:500, count:2, rem:110}, "en"), "2 × 0.5 L + 110 ml");
  assert.equal(formatBottles({size:1000, count:1, rem:0}, "en"), "1 L");
  assert.equal(formatBottles({size:750, count:1, rem:0}, "en"), "0.75 L");
  assert.equal(formatBottles(null, "ru"), "");
});

test("roundCount and pluralRu", () => {
  assert.equal(roundCount(0.3, 1), 1);
  assert.equal(roundCount(0.1, 0.25), 0.25);
  assert.equal(roundCount(1.4, 0.5), 1.5);
  assert.deepEqual([1,2,5,21,1.5].map(n => pluralRu(n)), ["one","few","many","one","few"]);
  assert.equal(pluralRu(11), "many");
  assert.equal(pluralRu(112), "many");
});

test("cups mode: the base liquor in ¼ cups plus fl oz", () => {
  assert.equal(formatAmount({qty:1064, unit:"ml", ing:vodka, role:"base", system:"cups", lang:"en"}), "4½ cups (36 fl oz)");
  assert.equal(formatAmount({qty:1064, unit:"ml", ing:vodka, role:"base", system:"cups", lang:"ru"}), "4½ чашки (36 жидк. унц.)");
  assert.equal(formatAmount({qty:1110, unit:"ml", ing:vodka, role:"base", system:"cups", lang:"en"}), "4¾ cups (38 fl oz)");
  assert.equal(formatAmount({qty:500, unit:"ml", ing:vodka, role:"base", system:"cups", lang:"en"}), "2 cups (17 fl oz)");
  // A liquid that is not the base stays a plain cup measure.
  assert.equal(formatAmount({qty:236.6, unit:"ml", ing:{kind:"liquid", us:"cups"}, system:"cups", lang:"en"}), "1 cup");
});

test("spoon rows: the spoon grid first, then the unit (≥ 3 tsp reads as tbsp)", () => {
  const solid = {kind:"solid"};
  assert.equal(formatAmount({qty:3.3, unit:"tsp", ing:solid, system:"metric", lang:"ru"}), "1 ст. л.");
  assert.equal(formatAmount({qty:2.9, unit:"tsp", ing:solid, system:"metric", lang:"en"}), "1 tbsp");
  assert.equal(formatAmount({qty:2.5, unit:"tsp", ing:solid, system:"metric", lang:"en"}), "2½ tsp");
  assert.equal(formatAmount({qty:6.2, unit:"tsp", ing:solid, system:"us", lang:"en"}), "2 tbsp");
  // A tbsp row never drops to tsp.
  assert.equal(formatAmount({qty:0.5, unit:"tbsp", ing:solid, system:"us", lang:"en"}), "½ tbsp");
});

test("≥ 4 tbsp reads as cups (¼-cup grid) in US and cups modes; metric keeps spoons", () => {
  const liquid = {kind:"liquid", us:"spoons"};
  assert.equal(formatAmount({qty:4.2, unit:"tbsp", ing:liquid, system:"us", lang:"en"}), "¼ cup");
  assert.equal(formatAmount({qty:4.2, unit:"tbsp", ing:liquid, system:"cups", lang:"ru"}), "¼ чашки");
  assert.equal(formatAmount({qty:4.2, unit:"tbsp", ing:liquid, system:"metric", lang:"ru"}), "4¼ ст. л.");
  assert.equal(formatAmount({qty:3.5, unit:"tbsp", ing:liquid, system:"us", lang:"en"}), "3½ tbsp");
  // Sugar just under ¼ cup: "4 tbsp–⅜ cup" becomes "¼–⅜ cup".
  assert.equal(formatAmount({qty:[48.5, 75], unit:"g", ing:sugar, system:"us", lang:"en"}), "¼–⅜ cup (49–75 g)");
  assert.equal(formatAmount({qty:48.5, unit:"g", ing:sugar, system:"cups", lang:"en"}), "¼ cup");
});

test("both ends of a range use the larger end's unit", () => {
  assert.equal(formatAmount({qty:[10, 20], unit:"g", ing:sugar, system:"us", lang:"en"}), "1–1½ tbsp (10–20 g)");
  assert.equal(formatAmount({qty:[2.5, 3.5], unit:"tsp", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "¾–1¼ ст. л.");
});

test("US spoon-measured weights beyond 4 tbsp switch to ounces", () => {
  const juniper = {kind:"solid", gPerTsp:1.75, us:"spoons"};
  assert.equal(formatAmount({qty:[36.75, 42], unit:"g", ing:juniper, system:"us", lang:"en"}), "1¼–1½ oz");
  assert.equal(formatAmount({qty:[20, 30], unit:"g", ing:juniper, system:"us", lang:"en"}), "¾–1 oz");
  assert.equal(formatAmount({qty:12, unit:"g", ing:juniper, system:"us", lang:"en"}), "2½ tbsp");
});
