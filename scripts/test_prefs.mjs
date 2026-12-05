import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULTS, loadPrefs, savePrefs, prefsToSearch} from "../site/prefs.mjs";

const JARS = ["ball-wm-64", "ball-nm-32", "bottle-750"];
const KEY = "infusion-prefs";
const fake = (init) => {
  const m = new Map(init ? [[KEY, init]] : []);
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m};
};
const load = (st, search = "", slug = "cherry") => loadPrefs(st, search, JARS, slug);

test("defaults with empty storage and URL", () => {
  const p = load(fake());
  assert.deepEqual(p, {units: "metric", jar: "ball-wm-64", customMl: 1000, headspace: 5, choices: {alts: {}, forms: {}}});
  assert.deepEqual(DEFAULTS, {units: "metric", jar: "ball-wm-64", headspace: 5});
});

test("round trip through storage", () => {
  const st = fake();
  const prefs = {units: "cups", jar: "custom", customMl: 1500, headspace: 12,
    choices: {alts: {sugar: "honey"}, forms: {cherry: "frozen"}}};
  savePrefs(st, prefs, "cherry");
  assert.equal(JSON.parse(st.m.get(KEY)).v, 1);
  assert.deepEqual(load(st), prefs);
  assert.deepEqual(load(st, "", "other").choices, {alts: {}, forms: {}});
});

test("saving one recipe keeps the others; no slug leaves recipes alone", () => {
  const st = fake();
  const base = {units: "us", jar: "recipe", customMl: 500, headspace: 0};
  savePrefs(st, {...base, choices: {alts: {sugar: "honey"}, forms: {}}}, "a");
  savePrefs(st, {...base, choices: {alts: {}, forms: {x: "frozen"}}}, "b");
  savePrefs(st, {...base, units: "metric", choices: {alts: {zzz: "yyy"}, forms: {}}}, null);
  assert.deepEqual(load(st, "", "a").choices.alts, {sugar: "honey"});
  assert.deepEqual(load(st, "", "b").choices.forms, {x: "frozen"});
  assert.equal(load(st, "", null).units, "metric");
  assert.deepEqual(load(st, "", null).choices, {alts: {}, forms: {}});
  assert.equal(JSON.parse(st.m.get(KEY)).recipes.null, undefined);
});

test("URL beats storage", () => {
  const st = fake();
  savePrefs(st, {units: "cups", jar: "bottle-750", customMl: 700, headspace: 20, choices: {alts: {}, forms: {}}}, "cherry");
  const p = load(st, "?jar=ball-nm-32&head=3&units=us");
  assert.equal(p.jar, "ball-nm-32");
  assert.equal(p.headspace, 3);
  assert.equal(p.units, "us");
  assert.equal(p.customMl, 700);
});

test("URL alt/form override stored choices for the current slug", () => {
  const st = fake();
  savePrefs(st, {...DEFAULTS, customMl: 1000, choices: {alts: {sugar: "honey"}, forms: {cherry: "frozen"}}}, "cherry");
  const p = load(st, "?alt=sugar:agave,rum:vodka&form=berry:frozen");
  assert.deepEqual(p.choices, {alts: {sugar: "agave", rum: "vodka"}, forms: {berry: "frozen"}});
  assert.deepEqual(load(st, "?alt=sugar:agave").choices.forms, {cherry: "frozen"});
  assert.deepEqual(load(st, "?alt=sugar:agave", null).choices, {alts: {}, forms: {}});
});

test("junk URL values", () => {
  assert.equal(load(fake(), "?jar=nope").jar, "ball-wm-64");
  assert.equal(load(fake(), "?jar=recipe").jar, "recipe");
  assert.equal(load(fake(), "?head=-5").headspace, 0);
  assert.equal(load(fake(), "?head=999").headspace, 30);
  assert.equal(load(fake(), "?head=abc").headspace, 5);
  assert.equal(load(fake(), "?head=").headspace, 5);
  assert.equal(load(fake(), "?head=7.6").headspace, 8);
  assert.equal(load(fake(), "?units=imperial").units, "metric");
  const st = fake();
  savePrefs(st, {units: "us", jar: "bottle-750", customMl: 1000, headspace: 9, choices: {alts: {}, forms: {}}}, "cherry");
  const p = load(st, "?jar=nope&head=abc&units=imperial");
  assert.deepEqual([p.jar, p.headspace, p.units], ["bottle-750", 9, "us"]);
});

test("custom jar in URL", () => {
  assert.deepEqual(pick(load(fake(), "?jar=custom:50")), ["custom", 100]);
  assert.deepEqual(pick(load(fake(), "?jar=custom:99999")), ["custom", 10000]);
  assert.deepEqual(pick(load(fake(), "?jar=custom:1250")), ["custom", 1250]);
  assert.deepEqual(pick(load(fake(), "?jar=custom:abc")), ["ball-wm-64", 1000]);
  assert.equal(load(fake(), "?jar=custom").jar, "custom");
});
const pick = (p) => [p.jar, p.customMl];

test("syntactically valid alt/form pairs are kept, junk dropped", () => {
  const p = load(fake(), "?alt=honey:bacon,BAD:x,a:,:b,nocolon,ok-1:ok-2&form=a:fresh,b:thawed,c:frozen");
  assert.deepEqual(p.choices.alts, {honey: "bacon", "ok-1": "ok-2"});
  assert.deepEqual(p.choices.forms, {a: "fresh", c: "frozen"});
  assert.deepEqual(load(fake(), "?alt=__proto__:x").choices.alts, {});
});

test("broken storage falls back to defaults", () => {
  const throwing = {getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }};
  assert.equal(load(throwing).jar, "ball-wm-64");
  assert.doesNotThrow(() => savePrefs(throwing, {...DEFAULTS, customMl: 1000, choices: {alts: {}, forms: {}}}, "x"));
  for (const bad of ["{", "null", "[]", "5", '{"v":2,"units":"us","headspace":1}', '{"units":"us"}'])
    assert.deepEqual(load(fake(bad)), load(fake()), bad);
  assert.doesNotThrow(() => load(null));
  assert.doesNotThrow(() => savePrefs(null, {...DEFAULTS}, "x"));
});

test("junk stored fields are ignored per field", () => {
  const st = fake(JSON.stringify({v: 1, units: "x", jar: "gone", customMl: 5, headspace: 77,
    recipes: {cherry: {alts: {a: "b", C: "d"}, forms: {a: "stale"}}}}));
  const p = load(st);
  assert.deepEqual([p.units, p.jar, p.customMl, p.headspace], ["metric", "ball-wm-64", 100, 30]);
  assert.deepEqual(p.choices, {alts: {a: "b"}, forms: {}});
});

test("prefsToSearch keeps other params, omits defaults, drops legacy", () => {
  const prefs = {...DEFAULTS, customMl: 1000, choices: {alts: {}, forms: {}}};
  assert.equal(prefsToSearch(prefs, ""), "");
  assert.equal(prefsToSearch(prefs, "?lang=ru&recipe=cherry&view=jars&q=a%20b&temp=1&servings=2"),
    "?lang=ru&recipe=cherry&view=jars&q=a+b&temp=1&servings=2");
  assert.equal(prefsToSearch(prefs, "?ml=1000&vegan=1&vopts=2:maple&lang=en"), "?lang=en");
  assert.equal(prefsToSearch(prefs, "?jar=recipe&head=9&units=us&alt=a:b&form=a:frozen&lang=en"), "?lang=en");
});

test("prefsToSearch writes non-default choices", () => {
  const prefs = {units: "cups", jar: "custom", customMl: 1250, headspace: 0,
    choices: {alts: {sugar: "honey", rum: "vodka"}, forms: {cherry: "frozen", fig: "fresh"}}};
  assert.equal(prefsToSearch(prefs, "?lang=ru"),
    "?lang=ru&jar=custom:1250&head=0&units=cups&alt=sugar:honey,rum:vodka&form=cherry:frozen,fig:fresh");
  assert.equal(prefsToSearch({...prefs, jar: "recipe"}, "").includes("jar=recipe"), true);
  const back = loadPrefs(fake(), prefsToSearch(prefs, ""), JARS, "x");
  assert.deepEqual(back, prefs);
});
