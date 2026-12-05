import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveRow, rowAlternatives, veganStatus } from "../site/subs.mjs";
import { rowLabel, defaultLabel, prepText } from "../site/text.mjs";

const cat = JSON.parse(readFileSync(new URL("../site/ingredients.json", import.meta.url), "utf8"));
const M = lang => ({ lang, system: "metric" });
const label = (row, choices, lang, system = "metric") =>
  rowLabel(resolveRow(row, cat, choices), row, cat, { lang, system });

const honeyRow = { id: "honey", qty: 15, unit: "g" };

test("substitutes scale the amount and are named in the right case", () => {
  assert.equal(label(honeyRow, { alts: { honey: "maple-syrup" } }, "ru"), "21 г кленового сиропа");
  assert.equal(label(honeyRow, { alts: { honey: "sugar" } }, "en"), "14 g sugar");
  assert.equal(label(honeyRow, { alts: { honey: "bacon" } }, "en"), "15 g honey"); // unknown alt ignored
  assert.equal(label(honeyRow, {}, "ru"), "15 г мёда");
});

test("an alt can change the unit", () => {
  const pod = { id: "vanilla-pod", qty: 0.5, unit: "pod" };
  const ext = resolveRow(pod, cat, { alts: { "vanilla-pod": "vanilla-extract" } });
  assert.equal(ext.unit, "tbsp");
  assert.equal(ext.qty, 0.5);
  assert.equal(ext.id, "vanilla-extract");
  assert.equal(ext.sourceId, "vanilla-pod");
  assert.equal(ext.alt, "vanilla-extract");
  assert.ok(ext.note.en);
  assert.equal(label(pod, {}, "ru"), "½ стручка ванили");
});

test("ranges scale at both ends and agree with the numeral", () => {
  const row = { id: "mandarin", qty: [3, 4], unit: "pc" };
  assert.equal(label(row, {}, "ru"), "3–4 мандарина");
  assert.equal(label(row, {}, "en"), "3–4 mandarins");
  assert.equal(label({ id: "mandarin", qty: 5, unit: "pc" }, {}, "ru"), "5 мандаринов");
  assert.equal(label({ id: "mandarin", qty: 1, unit: "pc" }, {}, "ru"), "1 мандарин");
  const r = resolveRow({ id: "honey", qty: [10, 20], unit: "g" }, cat, { alts: { honey: "maple-syrup" } });
  assert.deepEqual(r.qty, [14, 28]);
});

test("zest alts are picked by the row's unit", () => {
  const byWeight = resolveRow({ id: "lemon-zest", qty: 10, unit: "g" }, cat, { alts: { "lemon-zest": "dried-citrus-peel" } });
  assert.equal(byWeight.factor, 0.2);
  assert.equal(byWeight.qty, 2);
  const byFruit = resolveRow({ id: "lemon-zest", qty: 5, unit: "pc" }, cat, { alts: { "lemon-zest": "dried-citrus-peel" } });
  assert.equal(byFruit.factor, 1.2);
  assert.equal(byFruit.unit, "g");
  assert.equal(byFruit.qty, 6);
  assert.equal(rowAlternatives({ id: "lemon-zest", qty: 5, unit: "pc" }, cat).filter(a => a.to === "dried-citrus-peel").length, 1);
  assert.equal(rowAlternatives({ id: "lemon-zest", qty: 10, unit: "g" }, cat).filter(a => a.to === "dried-citrus-peel").length, 1);
});

test("forms default to the one marked default, and choices apply", () => {
  const id = Object.keys(cat).find(k => cat[k].forms);
  const def = Object.keys(cat[id].forms).find(f => cat[id].forms[f].default);
  assert.equal(resolveRow({ id, qty: 100, unit: "g" }, cat, {}).form, def);
  const other = Object.keys(cat[id].forms).find(f => f !== def);
  assert.equal(resolveRow({ id, qty: 100, unit: "g" }, cat, { forms: { [id]: other } }).form, other);
  assert.equal(resolveRow({ id, qty: 100, unit: "g" }, cat, { forms: { [id]: "nope" } }).form, def);
  assert.equal(resolveRow(honeyRow, cat, {}).form, undefined);
});

test("row alts restrict the list and may add row-specific entries", () => {
  assert.deepEqual(rowAlternatives({ id: "honey", qty: 15, unit: "g", alts: ["sugar"] }, cat).map(a => a.to), ["sugar"]);
  assert.deepEqual(rowAlternatives({ id: "honey", qty: 15, unit: "g", alts: ["sugar", "bacon", "agave-syrup"] }, cat).map(a => a.to),
    ["sugar", "agave-syrup"]);
  assert.deepEqual(rowAlternatives(honeyRow, cat).map(a => a.to), ["agave-syrup", "maple-syrup", "sugar"]);
  const own = { to: "cane-sugar", factor: 0.5, note: { ru: "р", en: "e" } };
  const row = { id: "honey", qty: 10, unit: "g", alts: ["sugar", own] };
  assert.deepEqual(rowAlternatives(row, cat).map(a => a.to), ["sugar", "cane-sugar"]);
  assert.equal(resolveRow(row, cat, { alts: { honey: "cane-sugar" } }).qty, 5);
  assert.equal(resolveRow(row, cat, { alts: { honey: "maple-syrup" } }).alt, null);
});

test("count nouns are not duplicated and agree with the number", () => {
  for (const [id, unit, n, ru, en] of [
    ["vanilla-pod", "pod", 1, "1 стручок ванили", "1 vanilla pod"],
    ["vanilla-pod", "pod", 21, "21 стручок ванили", "21 vanilla pods"],
    ["vanilla-pod", "pod", 2, "2 стручка ванили", "2 vanilla pods"],
    ["cinnamon-stick", "stick", 1, "1 палочка корицы", "1 cinnamon stick"],
    ["cinnamon-stick", "stick", 21, "21 палочка корицы", "21 cinnamon sticks"],
    ["mandarin", "pc", 21, "21 мандарин", "21 mandarins"],
  ]) {
    const row = { id, qty: n, unit };
    assert.equal(label(row, {}, "ru"), ru);
    assert.equal(label(row, {}, "en"), en);
  }
  const leaf = Object.keys(cat).find(k => cat[k].measure === "count" && cat[k].name.ru.one && /лист/.test(cat[k].name.ru.one));
  if (leaf) for (const n of [1, 21]) assert.doesNotMatch(label({ id: leaf, qty: n, unit: "leaf" }, {}, "ru"), /лист\S*.*лист/);
});

test("mixed fractions agree with the whole part", () => {
  assert.equal(label({ id: "mandarin", qty: 1.5, unit: "pc" }, {}, "en"), "1½ mandarins");
  assert.equal(label({ id: "mandarin", qty: 2.5, unit: "pc" }, {}, "en"), "2½ mandarins");
  assert.equal(label({ id: "mandarin", qty: 0.5, unit: "pc" }, {}, "en"), "½ mandarin");
  assert.equal(label({ id: "vanilla-pod", qty: 1.5, unit: "pod" }, {}, "en"), "1½ vanilla pods");
  assert.equal(label({ id: "vanilla-pod", qty: 1.5, unit: "pod" }, {}, "ru"), "1½ стручка ванили");
});

test("bottled juice notes do not contradict the factor", () => {
  for (const id of ["lemon-juice", "lime-juice"]) {
    const a = cat[id].alts.find(x => /bottled/.test(x.to));
    assert.equal(a.factor, 1);
    assert.doesNotMatch(a.note.en + a.note.ru, /1[.,]25/);
  }
});

test("templates apply only when no alt is chosen", () => {
  const row = { id: "lemon-zest", qty: 5, unit: "pc", text: { en: "Zest of {n} {pl:lemon|lemons}", ru: "Цедра {n} {pl:лимон|лимона|лимонов}" } };
  assert.equal(label(row, {}, "en"), "Zest of 5 lemons");
  assert.equal(label({ ...row, qty: 1 }, {}, "en"), "Zest of 1 lemon");
  assert.equal(label({ ...row, qty: 3 }, {}, "ru"), "Цедра 3 лимона");
  const tpl = { id: "vodka", qty: 500, unit: "ml", role: "base", text: { en: "{q} vodka (40%)", ru: "{q} водки (40%)" } };
  assert.equal(label(tpl, {}, "ru"), "500 мл водки (40%)");
  assert.equal(label({ ...honeyRow, text: { en: "{q} of honey" } }, { alts: { honey: "sugar" } }, "en"), "14 g sugar");
});

test("ru {pl} takes an optional fourth form for fractions (genitive singular)", () => {
  const row = qty => ({ id: "lemon-zest", qty, unit: "pc",
    text: { ru: "цедра {n} {pl:лимона|лимонов|лимонов|лимона}", en: "zest of {n} {pl:lemon|lemons}" } });
  assert.equal(label(row(0.5), {}, "ru"), "цедра ½ лимона");
  assert.equal(label(row(1.5), {}, "ru"), "цедра 1½ лимона");
  assert.equal(label(row(1), {}, "ru"), "цедра 1 лимона");
  assert.equal(label(row(2), {}, "ru"), "цедра 2 лимонов");
  assert.equal(label(row(0.5), {}, "en"), "zest of ½ lemon");
  const chili = { id: "chili", qty: [0.25, 0.5], unit: "pc",
    text: { ru: "{n} {pl:небольшой чили|небольших чили|небольших чили|небольшого чили}", en: "{n} small chili" } };
  assert.equal(label(chili, {}, "ru"), "¼–½ небольшого чили");
  assert.equal(label({ ...chili, qty: 3 }, {}, "ru"), "3 небольших чили");
  // Three forms: fractions keep using the "few" form.
  const pod = { id: "vanilla-pod", qty: 0.5, unit: "pod", text: { ru: "{n} {pl:стручок|стручка|стручков} ванили" } };
  assert.equal(label(pod, {}, "ru"), "½ стручка ванили");
});

test("count steps let recipes write quarter zests and half a star anise", () => {
  assert.equal(label({ id: "orange-zest", qty: 0.25, unit: "pc", text: { en: "zest of {n} orange" } }, {}, "en"), "zest of ¼ orange");
  assert.equal(label({ id: "star-anise", qty: 0.5, unit: "pc" }, {}, "en"), "½ star anise");
});

test("defaultLabel", () => {
  assert.equal(defaultLabel("agave-syrup", "15 г", 15, cat, "ru"), "15 г сиропа агавы");
  assert.equal(defaultLabel("mandarin", "3", 3, cat, "ru"), "3 мандарина");
  assert.equal(defaultLabel("mandarin", "1", 1, cat, "en"), "1 mandarin");
  assert.equal(defaultLabel("mandarin", "2", 2, cat, "en"), "2 mandarins");
});

test("prepText swaps tokens for the chosen name in the right case", () => {
  const r = { ingredients: [{ id: "vodka", qty: 500, unit: "ml", role: "base" }, honeyRow] };
  const p = { ...r, prep: { ru: "Смешайте с водкой, {honey:ins} и соком.", en: "Mix with {honey:one} and juice." } };
  assert.equal(prepText(p, cat, { alts: { honey: "agave-syrup" } }, "ru"), "Смешайте с водкой, сиропом агавы и соком.");
  assert.equal(prepText(p, cat, {}, "ru"), "Смешайте с водкой, мёдом и соком.");
  assert.equal(prepText(p, cat, { alts: { honey: "sugar" } }, "en"), "Mix with sugar and juice.");
  assert.equal(prepText(p, cat, { alts: { honey: "bacon" } }, "en"), "Mix with honey and juice.");
});

test("veganStatus", () => {
  const vodka = { id: "vodka", qty: 500, unit: "ml", role: "base" };
  assert.equal(veganStatus({ ingredients: [vodka, honeyRow] }, cat), "can-be-vegan");
  assert.equal(veganStatus({ ingredients: [vodka, { id: "sugar", qty: 50, unit: "g" }] }, cat), "vegan");
  const nonVeganNoAlt = Object.keys(cat).find(k => !cat[k].vegan && !(cat[k].alts || []).some(a => cat[a.to].vegan));
  if (nonVeganNoAlt) assert.equal(veganStatus({ ingredients: [vodka, { id: nonVeganNoAlt, qty: 1, unit: "g" }] }, cat), "no");
});

test("an optional row stays optional when a substitute is chosen", () => {
  const row = { id: "vanilla-pod", qty: 0.5, unit: "pod", optional: true,
    text: { ru: "{n} {pl:стручок|стручка|стручков} ванили (по желанию)", en: "{n} vanilla {pl:pod|pods} (optional)" } };
  const ext = { alts: { "vanilla-pod": "vanilla-extract" } };
  assert.equal(label(row, ext, "ru"), "½ ст. л. ванильного экстракта (по желанию)");
  assert.equal(label(row, ext, "en"), "½ tbsp vanilla extract (optional)");
  assert.equal(label(row, {}, "en"), "½ vanilla pod (optional)");
  const plain = { id: "vanilla-pod", qty: 0.5, unit: "pod" };
  assert.equal(label(plain, ext, "en"), "½ tbsp vanilla extract");
});

test("a row's own form pins it and ignores the chosen form", () => {
  const pinned = { id: "strawberry", qty: 250, unit: "g", form: "frozen" };
  assert.equal(resolveRow(pinned, cat, {}).form, "frozen");
  assert.equal(resolveRow(pinned, cat, { forms: { strawberry: "fresh" } }).form, "frozen");
  assert.equal(resolveRow({ id: "strawberry", qty: 250, unit: "g" }, cat, { forms: { strawberry: "frozen" } }).form, "frozen");
  const recipes = JSON.parse(readFileSync(new URL("../site/recipes.json", import.meta.url), "utf8"));
  const shake = recipes.find(r => r.slug === "vegan-strawberry-milkshake");
  assert.equal(shake.ingredients.find(r => r.id === "strawberry").form, "frozen");
  // Every pinned form exists on its ingredient.
  for (const r of recipes) for (const row of r.ingredients)
    if (row.form) assert.ok(cat[row.id].forms?.[row.form], `${r.slug}: ${row.id} has no form ${row.form}`);
});

test("a chosen form carries over to a substitute that has it", () => {
  const row = { id: "sour-cherry", qty: 300, unit: "g", alts: ["sweet-cherry"] };
  const r = resolveRow(row, cat, { alts: { "sour-cherry": "sweet-cherry" }, forms: { "sour-cherry": "frozen" } });
  assert.equal(r.id, "sweet-cherry");
  assert.equal(r.form, "frozen");
  assert.equal(resolveRow(row, cat, { alts: { "sour-cherry": "sweet-cherry" } }).form, "fresh");
});
