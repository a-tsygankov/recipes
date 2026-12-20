// Dishes: rows without a catalogue id, cups, text-only rows (site/text.mjs, site/units.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {rowLabel} from "../site/text.mjs";
import {resolveRow, veganStatus} from "../site/subs.mjs";

const cat = JSON.parse(readFileSync(new URL("../site/ingredients.json", import.meta.url)));
const dish = JSON.parse(readFileSync(new URL("./fixtures/dish-recipe.json", import.meta.url)));
const label = (i, lang = "en", system = "metric", k = 1) => {
  const row = dish.ingredients[i], x = resolveRow(row, cat, {});
  const qty = x.qty == null ? x.qty : Array.isArray(x.qty) ? x.qty.map(v => v * k) : x.qty * k;
  return rowLabel({...x, qty}, row, cat, {lang, system});
};

test("cups stay cups in every system", () => {
  for (const system of ["metric", "us", "cups"]) {
    assert.equal(label(0, "en", system), "2 cups rice");
    assert.equal(label(0, "ru", system), "2 чашки риса");
  }
  assert.equal(label(0, "en", "metric", 0.25), "½ cup rice");
});

test("counted rows without an id read as plain numbers", () => {
  assert.equal(label(1, "en"), "4 garlic cloves");
  assert.equal(label(1, "ru"), "4 зубчика чеснока");
  assert.equal(label(1, "en", "metric", 0.25), "1 garlic clove");
});

test("weighed rows without an id still switch units", () => {
  assert.equal(label(2, "en"), "30 g butter");
  assert.equal(label(2, "en", "us"), "1 oz butter");
});

test("a row without an amount is its text", () => {
  assert.equal(label(3, "en"), "salt to taste");
  assert.equal(label(3, "ru"), "соль по вкусу");
});

test("unknown ingredients never claim to be vegan", () => {
  assert.equal(veganStatus(dish, cat), "no");
});
