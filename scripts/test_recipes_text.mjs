// The structured recipe rows must render the text the site showed before the
// migration (scripts/fixtures/ingredient-text-v1.json), apart from the listed changes.
// Recipes added after the migration are not in the fixture; the other checks cover them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveRow, rowAlternatives, veganStatus } from "../site/subs.mjs";
import { rowLabel, prepText } from "../site/text.mjs";

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cat = read("../site/ingredients.json");
const recipes = read("../site/recipes.json");
const { changes, ...v1 } = read("./fixtures/ingredient-text-v1.json");
const LANGS = ["ru", "en"];
const isInfusion = r => r.type !== "cold";
const TOKEN = /\{([a-z0-9-]+):([a-z]+)\}/g;
const CASES = { ru: ["nom", "gen", "acc", "ins"], en: ["one", "other"] };

test("the fixture covers every migrated recipe and its changes point at real rows", () => {
  const slugs = new Set(recipes.map(r => r.slug));
  assert.equal(Object.keys(v1).length, 33);
  for (const slug of Object.keys(v1)) assert.ok(slugs.has(slug), slug + " is still a recipe");
  for (const [slug, byLang] of Object.entries(changes)) {
    for (const [lang, byIndex] of Object.entries(byLang)) {
      for (const [i, c] of Object.entries(byIndex)) {
        assert.ok(v1[slug][lang][i] !== undefined, `${slug} ${lang} ${i}`);
        assert.notEqual(c.to, v1[slug][lang][i], `${slug} ${lang} ${i} is not a change`);
        assert.ok(c.why, `${slug} ${lang} ${i} why`);
      }
    }
  }
});

test("as written, metric, every row renders exactly the v1 text", () => {
  for (const r of recipes.filter(x => v1[x.slug])) {
    for (const lang of LANGS) {
      const want = v1[r.slug][lang].map((s, i) => changes[r.slug]?.[lang]?.[i]?.to ?? s);
      const got = r.ingredients.map(row =>
        rowLabel(resolveRow(row, cat, {}), row, cat, { lang, system: "metric" }));
      assert.deepEqual(got, want, `${r.slug} ${lang}`);
    }
  }
});

test("every row id exists in the catalogue; exactly one base row per infusion; ru and en render the same number of rows", () => {
  for (const r of recipes) {
    assert.ok(Array.isArray(r.ingredients), r.slug);
    assert.equal("frozen" in r, false, r.slug + " recipe-level frozen");
    for (const row of r.ingredients) {
      assert.ok(cat[row.id], `${r.slug}: ${row.id}`);
      const qty = Array.isArray(row.qty) ? row.qty : [row.qty];
      assert.ok(qty.length >= 1 && qty.length <= 2 && qty.every(v => Number.isFinite(v) && v > 0), `${r.slug}: ${row.id} qty`);
      if (qty.length === 2) assert.ok(qty[0] < qty[1], `${r.slug}: ${row.id} range`);
      assert.ok(typeof row.unit === "string" && row.unit, `${r.slug}: ${row.id} unit`);
      if (row.stage !== undefined) assert.ok(["infuse", "finish"].includes(row.stage), `${r.slug}: ${row.id} stage`);
      if (row.measure !== undefined) assert.equal(row.measure, "taste", `${r.slug}: ${row.id} measure`);
      if (row.text) for (const lang of LANGS) assert.ok(row.text[lang], `${r.slug}: ${row.id} text.${lang}`);
    }
    const base = r.ingredients.filter(row => row.role === "base");
    if (isInfusion(r)) {
      assert.equal(base.length, 1, r.slug);
      assert.equal(r.ingredients[0], base[0], r.slug + " base row first");
      assert.ok(["vodka", "gin"].includes(base[0].id), r.slug + " base is vodka or gin");
      assert.deepEqual([base[0].qty, base[0].unit], [500, "ml"], r.slug);
    } else {
      assert.equal(base.length, 0, r.slug);
    }
    if (v1[r.slug]) for (const lang of LANGS) assert.equal(r.ingredients.length, v1[r.slug][lang].length, `${r.slug} ${lang}`);
  }
});

test("row alts name only substitutes the catalogue knows for that ingredient", () => {
  for (const r of recipes) {
    for (const row of r.ingredients) {
      if (!row.alts) continue;
      const known = new Set((cat[row.id].alts ?? []).map(a => a.to));
      for (const a of row.alts) {
        if (typeof a === "string") assert.ok(known.has(a), `${r.slug}: ${row.id} alt ${a}`);
        else assert.ok(cat[a.to], `${r.slug}: ${row.id} alt ${a.to}`);
      }
      const resolved = rowAlternatives(row, cat);
      assert.equal(resolved.length, row.alts.length, `${r.slug}: ${row.id} alts resolve`);
      // An object alt overrides the catalogue's alt to the same target; on its own it needs factor and note.
      for (const a of resolved) {
        assert.ok(Number.isFinite(a.factor) && a.factor > 0, `${r.slug}: ${row.id} alt ${a.to} factor`);
        assert.ok(a.note?.ru && a.note?.en, `${r.slug}: ${row.id} alt ${a.to} note`);
        for (const k of ["prep", "text"]) if (a[k]) assert.ok(a[k].ru && a[k].en, `${r.slug}: ${row.id} alt ${a.to} ${k}`);
      }
    }
  }
});

test("frozen-capable recipes are the nine berry and cherry ones", () => {
  const frozen = recipes.filter(r => isInfusion(r) && r.ingredients.some(row => cat[row.id].forms?.frozen)).map(r => r.slug);
  assert.deepEqual(frozen.sort(), ["blackberry", "blackcurrant", "blueberry", "blueberry-earl-grey", "cherry",
    "cranberry", "cranberry-orange-gin", "raspberry", "strawberry-basil", "strawberry-gin"]);
});

test("vegan status", () => {
  const canBe = ["horseradish", "pepper", "ginger-lemon", "raspberry", "thyme"];
  for (const r of recipes) {
    const status = veganStatus(r, cat);
    assert.equal(status, canBe.includes(r.slug) ? "can-be-vegan" : "vegan", r.slug);
    if ("vegan" in r) assert.equal(r.vegan, status === "vegan", r.slug + " stored vegan flag");
  }
  assert.equal(recipes.filter(r => !canBe.includes(r.slug)).length, 45);
});

// Every combination of vegan substitutes for the recipe's non-vegan rows, plus none.
function veganChoices(r) {
  const out = [{}];
  for (const row of r.ingredients) {
    if (cat[row.id].vegan) continue;
    for (const a of rowAlternatives(row, cat).filter(a => cat[a.to].vegan)) out.push({ alts: { [row.id]: a.to } });
  }
  return out;
}

test("prep renders without leftover tokens in both languages, with and without every vegan substitute", () => {
  let swapped = 0;
  for (const r of recipes) {
    for (const lang of LANGS) {
      for (const [, id, kase] of r.prep[lang].matchAll(TOKEN)) {
        assert.ok(r.ingredients.some(row => row.id === id), `${r.slug} ${lang}: {${id}} is not a row`);
        assert.ok(CASES[lang].includes(kase), `${r.slug} ${lang}: {${id}:${kase}}`);
      }
      for (const choices of veganChoices(r)) {
        const text = prepText(r, cat, choices, lang);
        assert.doesNotMatch(text, /[{}]/, `${r.slug} ${lang} ${JSON.stringify(choices)}`);
        if (choices.alts) swapped++;
      }
    }
  }
  assert.ok(swapped >= 4 * 2 * 3, "vegan substitutes were exercised");
});

test("substitutable ingredients are named by token in prep", () => {
  const tokens = r => new Set([...r.prep.ru.matchAll(TOKEN), ...r.prep.en.matchAll(TOKEN)].map(m => m[1]));
  const by = slug => tokens(recipes.find(r => r.slug === slug));
  for (const slug of ["horseradish", "pepper", "ginger-lemon", "raspberry"]) assert.ok(by(slug).has("honey"), slug);
  assert.ok(by("horseradish").has("lemon-juice"));
  assert.ok(by("mint-lime").has("lime-juice"));
  const r = recipes.find(x => x.slug === "horseradish");
  assert.match(prepText(r, cat, { alts: { honey: "maple-syrup" } }, "ru"), /кленовым сиропом/);
  assert.match(prepText(r, cat, { alts: { honey: "agave-syrup" } }, "en"), /agave syrup/);
});

// Words that name a substitutable ingredient in prep text. Sugar's substitutes are
// kinds of sugar, so "сахар" / "sugar" stays true for them and is not listed.
const ZEST = { ru: /цедр/i, en: /zest/i }, JUICE = { ru: /сок/i, en: /juice/i };
const PREP_WORDS = {
  apricot: { ru: /абрикос/i, en: /apricot/i }, basil: { ru: /базилик/i, en: /basil/i },
  dill: { ru: /укроп/i, en: /dill/i }, "earl-grey-tea": { ru: /чай(?!н)|эрл/i, en: /\btea\b|earl grey/i },
  ginger: { ru: /имбир/i, en: /ginger/i }, honey: { ru: /мёд/i, en: /honey/i },
  "lemon-zest": ZEST, "lime-zest": ZEST, "orange-zest": ZEST, "grapefruit-zest": ZEST,
  "lemon-juice": JUICE, "lime-juice": JUICE, mint: { ru: /мят/i, en: /\bmint/i },
  rosemary: { ru: /розмарин/i, en: /rosemary/i },
  tarragon: { ru: /тархун|эстрагон/i, en: /tarragon/i }, thyme: { ru: /чабрец/i, en: /thyme/i },
  "sour-cherry": { ru: /вишн|вишен/i, en: /\bsour\b|\btart\b|montmorency|morello/i },
  "vanilla-pod": { ru: /ванил/i, en: /vanilla/i },
};
const SUGARS = new Set(["sugar", "cane-sugar"]);
const PREP_PART = /\{([a-z0-9-]+)(?::[a-z]+|\|[^{}]*)\}/g;
const swappable = r => r.ingredients.filter(row => rowAlternatives(row, cat).length && !SUGARS.has(row.id));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("every substitutable ingredient has its prep words listed for this check", () => {
  for (const r of recipes) for (const row of swappable(r)) assert.ok(PREP_WORDS[row.id], `${r.slug}: ${row.id}`);
});

test("prep names substitutable ingredients only through {id:case} tokens or {id|clause} parts", () => {
  for (const r of recipes) for (const lang of LANGS) {
    const plain = r.prep[lang].replace(PREP_PART, "");
    for (const row of swappable(r)) assert.doesNotMatch(plain, PREP_WORDS[row.id][lang], `${r.slug} ${lang}: ${row.id} named outside a token`);
  }
});

test("a substitute's clause exists, in both languages, wherever prep has a clause for the row", () => {
  for (const r of recipes) for (const lang of LANGS) {
    for (const [, id] of r.prep[lang].matchAll(/\{([a-z0-9-]+)\|/g)) {
      const row = r.ingredients.find(x => x.id === id);
      assert.ok(row, `${r.slug} ${lang}: {${id}|…} is not a row`);
      for (const a of rowAlternatives(row, cat)) assert.ok(a.prep?.ru && a.prep?.en, `${r.slug}: ${id} -> ${a.to} prep`);
    }
  }
});

test("every single substitute renders prep without naming the replaced ingredient where it was replaced", () => {
  let checked = 0;
  for (const r of recipes) for (const row of swappable(r)) for (const alt of rowAlternatives(row, cat)) for (const lang of LANGS) {
    // Only this row's tokens and clauses: other rows (a second zest) keep their own names.
    const own = { ...r, prep: { [lang]: r.prep[lang].replace(PREP_PART, (m, id) => (id === row.id ? m : "")) } };
    const choices = { alts: { [row.id]: alt.to } };
    const text = prepText(own, cat, choices, lang);
    assert.doesNotMatch(prepText(r, cat, choices, lang), /[{}|]/, `${r.slug} ${lang} ${alt.to}`);
    const names = Object.values(cat[alt.to].name[lang]);
    const rest = [...names, alt.prep?.[lang] ?? ""].filter(Boolean).sort((a, b) => b.length - a.length)
      .reduce((s, n) => s.replace(new RegExp(escRe(n), "gi"), ""), text);
    assert.doesNotMatch(rest, PREP_WORDS[row.id][lang], `${r.slug} ${lang} ${row.id} -> ${alt.to}: ${text}`);
    checked++;
  }
  assert.ok(checked > 60, String(checked));
});

test("substitute clauses read in place: capitalized at a sentence start, as written otherwise", () => {
  const by = slug => recipes.find(r => r.slug === slug);
  assert.match(prepText(by("ginger-lemon"), cat, { alts: { ginger: "dried-ginger" } }, "ru"), /^Возьмите сушёный имбирь/);
  assert.match(prepText(by("ginger-lemon"), cat, {}, "ru"), /^Нарежьте имбирь тонко, снимите цедру/);
  assert.match(prepText(by("coffee-vanilla"), cat, { alts: { "vanilla-pod": "vanilla-extract" } }, "en"), /beans, add the vanilla extract, cover/);
  assert.match(prepText(by("blueberry"), cat, { alts: { "lemon-zest": "dried-citrus-peel" } }, "ru"), /Сушёную цедру цитрусовых уберите/);
  assert.doesNotMatch(prepText(by("cherry"), cat, { alts: { "sour-cherry": "sweet-cherry" } }, "en"), /Montmorency/);
});

test("the sweet cherry substitute still says pitted", () => {
  const r = recipes.find(x => x.slug === "cherry"), i = r.ingredients.findIndex(x => x.id === "sour-cherry");
  const row = r.ingredients[i], choices = { alts: { "sour-cherry": "sweet-cherry" } };
  assert.equal(rowLabel(resolveRow(row, cat, choices), row, cat, { lang: "ru" }), "300 г черешни без косточек");
  assert.equal(rowLabel(resolveRow(row, cat, choices), row, cat, { lang: "en" }), "300 g pitted sweet cherries");
});
