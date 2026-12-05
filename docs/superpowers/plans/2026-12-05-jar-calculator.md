# Jar Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the liquor-volume slider and the vegan switch with a jar-first calculator: structured ingredients, jar presets with a live headspace drawing, unit systems, fresh/frozen forms and substitutes, all remembered between visits.

**Architecture:** Data moves into `site/ingredients.json` (ingredient reference), `site/jars.json` (jar profiles) and structured rows in `site/recipes.json`. Pure ES modules do the work — `jar.mjs` (geometry), `units.mjs` (formatting), `subs.mjs` (substitutes, vegan status), `text.mjs` (labels, Russian grammar, prep tokens), `fill.mjs` (scaling), `prefs.mjs` (storage/URL), `jar-view.mjs` (SVG) — and `app.js` only wires them to the page.

**Tech Stack:** Static site, vanilla JS ES modules, no build step and no dependencies. Tests: `node:test` (Node 22) for modules, Python `unittest` for data, Playwright in CI only.

**Spec:** `docs/superpowers/specs/2026-12-04-jar-calculator-design.md` (approved). Reference numbers: `docs/ingredient-data.md`.

## Global Constraints

- No build step, no npm dependencies in `site/`; every module is a plain `.mjs` imported with a relative `./` path.
- Russian and English for every user-visible string; Russian uses `ё` and correct plural/case forms.
- Base recipe = 500 ml of 40 % vodka; `role: "base"` row exactly once per infusion.
- 1 US cup = 236.6 ml, 1 tbsp = 14.79 ml, 1 tsp = 4.93 ml, 1 fl oz = 29.57 ml.
- Displacement (ml per g): fresh fruit 0.95, dried fruit 0.75, dissolved sugar 0.63, honey 0.69, agave 0.71, maple 0.72; liquids 1 ml per ml.
- Fill: ranges count at their upper end; pieces ≤ 60 % of the space under the line; the finished drink (after straining, with finish rows) ≤ brimful; headspace applies only while infusing.
- Headspace slider 0–30 % step 1, default 5 %; default jar `ball-wm-64`.
- `localStorage` key `infusion-prefs`, JSON `{v:1,…}`; no cookies. URL parameters win over stored values.
- Slugs never change (recipe 4 stays `cherry`; its English name is "Sour cherry").
- Tests while working: run only the test files for what the task touched and report which ran and how many. Full suite once before the PR.
- Git: work on branch `jar-calculator`, commit per task there. Never commit to `main`; push and merge only when the owner asks (pushing `main` deploys).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Range collapse after rounding** — "50–80 g" scaled tiny (½ L jar) must not show "3–3 g"; equal ends render as one value. Test in Task 2.
2. **Stale or hostile stored prefs / URL** (`jar=nope`, `head=-5`, `head=999`, `alt=honey:bacon`, malformed JSON in storage, storage throwing) must fall back to defaults without breaking the page. Tests in Task 7.
3. **Substitute with a different unit** (vanilla pod → extract in tbsp) must change the unit in the label and in the fill, and scale like other rows. Test in Task 6.
4. **Custom jar extremes** (50 ml, 20 000 ml, non-numeric) must clamp to 100–10 000 ml and never yield NaN or negative amounts. Tests in Tasks 6 and 7.
5. **Count rounding at small scale** — ¼ vanilla pod or 1 clove must never round to 0; at `k = 0.3` a "1 clove" row still shows 1. Test in Task 2.

---

### Task 1: Jar presets and geometry

**Files:**
- Create: `site/jars.json`, `site/jar.mjs`
- Test: `scripts/test_jar.mjs`
- Modify: `.github/workflows/pages.yml` (add the test to the `node --test` line)

**Interfaces:**
- Produces:
  - `jars.json`: array of `{id, name:{ru,en}, nominalMl, brimMl, profile:{neckR, neckH, shoulderH, bodyR, depth, corner}}` (cm, inner). `brimMl` is the target the profile is calibrated to.
  - `profileVolume(profile) -> number` (ml, brimful), `radiusAt(profile, y) -> number`, `depthForHeadspace(profile, fraction) -> number` (cm below the rim), `customJar(ml) -> jar` (generic profile scaled to that brimful volume, `id: "custom"`, `custom: true`).

Profile shape (same as the prototype): neck cylinder `neckR` for `0…neckH`; shoulder `r = neckR + (bodyR−neckR)·sin(t·π/2)` over `shoulderH`; body `bodyR` down to `depth`, with a rounded bottom corner of radius `corner`. Integrate numerically (≥ 4000 slices).

Presets (target brimful, outer height H, body outer diameter D, inner opening): use inner radius = D/2 − 0.3 cm, depth = H − 0.8 cm, neckH 1.8 (regular, GOST) or 2.0 (wide); then set `shoulderH` (1.2–3.5) so `profileVolume` is within ±1 % of the target.

| id | name ru / en | nominal | brim | H mm | D mm | opening mm |
|---|---|---|---|---|---|---|
| `ball-wm-64` | Ball, широкое горло, 64 oz (½ галлона) / Ball wide mouth 64 oz (½ gal) | 1893 | 1956 | 232 | 116 | 76 |
| `ball-wm-32` | Ball, широкое горло, 32 oz / Ball wide mouth 32 oz | 946 | 950 | 164 | 98 | 76 |
| `ball-wm-16` | Ball, широкое горло, 16 oz / Ball wide mouth 16 oz | 473 | 485 | 121 | 83 | 76 |
| `ball-rm-32` | Ball, обычное горло, 32 oz / Ball regular mouth 32 oz | 946 | 965 | 166 | 100 | 60 |
| `ball-rm-16` | Ball, обычное горло, 16 oz / Ball regular mouth 16 oz | 473 | 488 | 131 | 77 | 60 |
| `ball-wm-24` | Ball, широкое горло, 24 oz / Ball wide mouth 24 oz | 710 | 730* | 173 | 83 | 76 |
| `ball-rm-8` | Ball, обычное горло, 8 oz (½ пинты) / Ball regular mouth 8 oz (half-pint) | 237 | 245 | 99 | 68 | 60 |
| `ball-wm-128` | Ball, широкое горло, 1 галлон (128 oz) / Ball wide mouth 1 gallon (128 oz) | 3785 | 3870* | 279 | 152 | 100 |
| `jar-3l` | Банка 3 л / Jar 3 L | 3000 | 3200 | 235 | 153 | 71 |
| `jar-1l` | Банка 1 л / Jar 1 L | 1000 | 1060 | 161 | 104 | 71 |
| `jar-05l` | Банка 0,5 л / Jar 0.5 L | 500 | 560 | 117 | 88 | 71 |

`ball-wm-64` uses exactly `{neckR:3.8, neckH:2.0, shoulderH:3.0, bodyR:5.5, depth:22.3, corner:0.9}`.

\* No published overflow capacity: estimates, marked `"estimate": true` in `jars.json`; if `shoulderH` alone can't reach the target, `bodyR` may move by ±0.3 cm. Order in `jars.json`: ball-wm-64, ball-wm-32, ball-wm-24, ball-wm-16, ball-rm-32, ball-rm-16, ball-rm-8, ball-wm-128, jar-3l, jar-1l, jar-05l.

- [ ] **Step 1: Write the failing tests** (`scripts/test_jar.mjs`)

```js
test("ball 64 oz matches the calibrated model", () => {
  const j = jars.find(j => j.id === "ball-wm-64");
  assert.ok(Math.abs(profileVolume(j.profile) - 1956) / 1956 < 0.01);
  const depths = [0.01, 0.02, 0.05, 0.10, 0.25].map(f => depthForHeadspace(j.profile, f));
  [0.43, 0.86, 2.15, 3.65, 6.80].forEach((d, i) => assert.ok(Math.abs(depths[i] - d) < 0.05, `${i}: ${depths[i]}`));
});
test("every preset is within 1 % of its brimful target and ids are unique", () => { /* loop jars */ });
test("depth grows monotonically with headspace and is 0 at 0 %", () => { /* 0..0.3 step 0.01 */ });
test("custom jar reproduces the requested volume", () => {
  for (const ml of [100, 750, 2500, 10000]) assert.ok(Math.abs(profileVolume(customJar(ml).profile) - ml) / ml < 0.01);
});
```

- [ ] **Step 2:** Run `node --test scripts/test_jar.mjs` — expect FAIL (module missing).
- [ ] **Step 3:** Implement `site/jar.mjs` and `site/jars.json` (calibrate each preset with a throwaway script; keep only the JSON).
- [ ] **Step 4:** Run `node --test scripts/test_jar.mjs` — expect PASS.
- [ ] **Step 5:** Add `scripts/test_jar.mjs` to the `node --test` line in `pages.yml`; commit "Add jar presets and geometry".

---

### Task 2: Units and number formatting

**Files:**
- Create: `site/units.mjs`
- Test: `scripts/test_units.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Produces:
  - `SYSTEMS = ["metric", "us", "cups"]`
  - `UNITS`: table `{g, ml, tsp, tbsp, pc, pod, stick, strip, leaf, sprig, pinch}` → `{ru:{one,few,many}, en:{one,other}}` names (`г`, `мл`, `ч. л.`, `ст. л.`, `стручок/стручка/стручков`, …).
  - `pluralRu(n) -> "one"|"few"|"many"` (fractions → `few`, e.g. "1,5 стручка").
  - `formatNumber(n, lang) -> string` (ru comma decimals, no grouping).
  - `formatAmount({qty, unit, ing, form, role, system, lang}) -> string` where `qty` is a number or `[lo, hi]`, `ing` the catalogue entry (for `gPerCup`, `gPerTsp`, `us`, `kind`), `role` the row role (`"base"` for the liquor).
  - `formatBottles(split, lang) -> string` (see Task 6 for `split`).
  - `roundCount(n, step) -> number` (never below `step`).

Rounding rules (the plan's decisions):
- metric g/ml: `< 10` → 1 decimal (drop `,0`), `10–100` → integer, `≥ 100` → nearest 5; liquor (`ing.kind === "liquid"` and `role base`) → nearest 10 ml.
- ranges: format both ends; if equal after rounding, show one value; separator `–` (en dash).
- us: weight → oz to ¼ below 16 oz ("10¾ oz"), else "1 lb 7½ oz"; `us: "weight+cups"` appends " (≈ 4½ cups)" / " (≈ 4½ чашки)" via `gPerCup` of the form, cups to nearest ¼; `us: "cups"` → cups (≥ ¼ cup, nearest ⅛) else tbsp (nearest ½) else tsp (nearest ¼, min ⅛), followed by grams in brackets "¾ cup (150 g)"; liquor → "40 fl oz (1180 ml)" (fl oz to 1).
- cups: like `us: "cups"` for everything with `gPerCup`/ml, without the grams; items without a volume conversion fall back to metric.
- spoon units (`tsp`, `tbsp`) are shown in spoons in every system ("½ ч. л.", "½ tsp"), as vulgar fractions ⅛ ¼ ⅓ ½ ⅔ ¾.
- count units: `roundCount` with the step from the row's unit (`pc` of fruit ½, `pc` of whole spice 1, `pod` ¼, `stick` ½, `leaf` 1, `sprig` ½, `strip` 1); displayed as fractions ("1½", "¼").
- Russian cup word: чашка/чашки/чашек; label text in help: «чашка (240 мл)».

- [ ] **Step 1: Write the failing tests** — exact strings:

```js
const sugar = {kind:"dissolves", gPerCup:200, gPerTsp:4.2, us:"cups"};
const berry = {kind:"solid", forms:{fresh:{gPerCup:148}, frozen:{gPerCup:155}}, us:"weight+cups"};
const vodka = {kind:"liquid", us:"weight"};
assert.equal(formatAmount({qty:[50,80], unit:"g", ing:sugar, system:"metric", lang:"ru"}), "50–80 г");
assert.equal(formatAmount({qty:[3.2,3.4], unit:"g", ing:sugar, system:"metric", lang:"en"}), "3.2–3.4 g");
assert.equal(formatAmount({qty:[2.96,3.04], unit:"g", ing:sugar, system:"metric", lang:"en"}), "3 g");   // Review Focus 1
assert.equal(formatAmount({qty:150, unit:"g", ing:sugar, system:"us", lang:"en"}), "¾ cup (150 g)");
assert.equal(formatAmount({qty:665, unit:"g", ing:berry, form:"fresh", system:"us", lang:"en"}), "1 lb 7½ oz (≈ 4½ cups)");
assert.equal(formatAmount({qty:665, unit:"g", ing:berry, form:"frozen", system:"cups", lang:"ru"}), "4¼ чашки");
assert.equal(formatAmount({qty:1110, unit:"ml", ing:vodka, role:"base", system:"us", lang:"en"}), "38 fl oz (1110 ml)");
assert.equal(formatAmount({qty:0.5, unit:"tsp", ing:{kind:"solid"}, system:"metric", lang:"ru"}), "½ ч. л.");
assert.equal(roundCount(0.3, 1), 1);    // Review Focus 5
assert.equal(roundCount(0.1, 0.25), 0.25);
assert.deepEqual([1,2,5,11,1.5].map(pluralRu), ["one","few","many","one","few"]);
```

- [ ] **Step 2:** Run `node --test scripts/test_units.mjs` — FAIL.
- [ ] **Step 3:** Implement `site/units.mjs`.
- [ ] **Step 4:** Run `node --test scripts/test_units.mjs` — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Add unit systems and formatting".

---

### Task 3: Ingredient catalogue

**Files:**
- Create: `site/ingredients.json`
- Test: `scripts/test_ingredients.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Produces `ingredients.json`: object keyed by id (kebab-case English) →

```
{ emoji, svg:false, vegan, kind: "liquid"|"dissolves"|"solid",
  name: { en:{one,other}, ru:{nom,gen,acc,ins, one?,few?,many?} },   // ru one/few/many: plural of the case used after numerals
  measure: "weight"|"volume"|"count"|"taste",
  mlPerG?, gPerCup?, gPerTsp?, gPerPiece?, forms?: {fresh:{gPerCup?,default:true}, frozen:{gPerCup?}},
  us: "weight"|"weight+cups"|"cups"|"spoons"|"count",
  alts?: [{to, factor, unit?, note:{ru,en}}],
  source? }
```

Content: every ingredient used by the 33 recipes (the id list in `docs/ingredient-icons/README.md` "Expected ids" plus `sour-cherry`, `sweet-cherry`, `blueberry` etc. as needed), with numbers from `docs/ingredient-data.md`. Where that file says "unsourced estimate", set `source: "estimate"`. Piece weights where no source exists (`source: "estimate"`): strip of zest 1 g, clove 0.1 g, allspice berry 0.2 g, black peppercorn 0.06 g, star anise 1.5 g, small chili 5 g, rosemary sprig 1.5 g, vanilla pod 4 g, juniper 0.05 g/berry if counted.

`vegan: false` only for `honey`. `forms` with `frozen` on: cranberry, sour-cherry, sweet-cherry, blackcurrant, strawberry, raspberry, blackberry, blueberry (the current `frozen: true` recipes).

Substitutes (spec table, final values):

| from | to (factor[, unit]) |
|---|---|
| honey | agave-syrup 1.0, maple-syrup 1.4, sugar 0.9 |
| sugar | cane-sugar 1.0, brown-sugar 1.0, beet-sugar 1.0 |
| cane-sugar | sugar 1.0, brown-sugar 1.0 |
| lemon-juice | bottled-lemon-juice 1.0; citric-acid 0.05 per ml (unit g) — the note says to add the same volume of water |
| lime-juice | bottled-lime-juice 1.0; citric-acid 0.05 (unit g) |
| lemon-zest, lime-zest, orange-zest, grapefruit-zest | dried-citrus-peel 0.2 by weight; for count rows: 1.2 g per fruit (unit g) |
| ginger | dried-ginger 0.25 |
| vanilla-pod | vanilla-extract 1 tbsp per pod (unit tbsp), vanilla-paste 1 tbsp per pod (unit tbsp) |
| basil / mint / dill / rosemary (fresh) | dried-herbs: basil 1/9, mint 1/5.5, dill 1/5.5, rosemary 1/3 (unit g; per-leaf/sprig rows convert via `gPerPiece`) |
| apricot | dried-apricot ⅓ |
| earl-grey-tea | tea-bag 0.5 per g (unit pc) |
| sour-cherry | sweet-cherry 1.0 (note: +4 g sugar per 100 g, half the acid; sugar at the lower end, 1–2 tsp lemon juice per 300 g) |

Every substitute carries a one-line note in ru and en (flavor caveat from `docs/ingredient-data.md` §4).

- [ ] **Step 1: Write the failing tests** (`scripts/test_ingredients.mjs`):
  - `every entry has emoji, kind, measure, us and both names` — loop.
  - `weights and volumes the display mode needs exist` — `us:"weight+cups"` ⇒ `gPerCup` (or every form has one); `us:"cups"` ⇒ `gPerCup`; `measure:"count"` ⇒ `gPerPiece`; `kind:"solid"|"dissolves"` ⇒ `mlPerG`.
  - `alts point to existing ids, factors are positive finite numbers, notes in both languages`.
  - `only honey is non-vegan`: `assert.deepEqual(Object.keys(cat).filter(k => !cat[k].vegan), ["honey"])`.
  - `honey substitutes`: `assert.deepEqual(cat.honey.alts.map(a => [a.to, a.factor]), [["agave-syrup",1],["maple-syrup",1.4],["sugar",0.9]])`.
  - `frozen forms` set equals the eight ids above.
- [ ] **Step 2:** Run `node --test scripts/test_ingredients.mjs` — FAIL.
- [ ] **Step 3:** Write `site/ingredients.json`.
- [ ] **Step 4:** Run the test — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Add ingredient reference data".

---

### Task 4: Substitutes, vegan status and text rendering

**Files:**
- Create: `site/subs.mjs`, `site/text.mjs`
- Test: `scripts/test_text.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Consumes: `formatAmount`, `pluralRu`, `UNITS`, `formatNumber` (Task 2); catalogue shape (Task 3).
- Produces:
  - `resolveRow(row, cat, choices) -> {id, sourceId, qty, unit, form, alt, note, factor}` — `choices = {alts:{[sourceId]: toId}, forms:{[sourceId]: "fresh"|"frozen"}}`; applies `factor` and `unit` of the chosen alt; ignores unknown choices; `qty` stays number or `[lo,hi]` (both ends × factor).
  - `rowAlternatives(row, cat) -> [{to, factor, unit?, note}]` — row `alts` (ids, in order) restrict/extend the catalogue list; for raspberry's sweetener row `sugar` comes first.
  - `veganStatus(recipe, cat) -> "vegan"|"can-be-vegan"|"no"`.
  - `rowLabel(resolved, row, cat, {lang, system}) -> string` — uses `row.text[lang]` template when the row has no alt chosen, else the alt ingredient's default label; placeholders `{q}`, `{n}`, `{pl:a|b|c}` (ru one|few|many, en one|other).
  - `defaultLabel(id, qtyText, n, cat, lang) -> string` — ru: `{q} + gen` for weight/volume ("15 г сиропа агавы"), plural by numeral for count; en: `{q} + one|other`.
  - `prepText(recipe, cat, choices, lang) -> string` — replaces tokens `{<sourceId>:<case|form>}` with the chosen ingredient's name in that case.

- [ ] **Step 1: Write the failing tests** with synthetic rows (no dependency on the migration):

```js
const honeyRow = {id:"honey", qty:15, unit:"g"};
assert.equal(rowLabel(resolveRow(honeyRow, cat, {alts:{honey:"maple-syrup"}}), honeyRow, cat, {lang:"ru", system:"metric"}), "21 г кленового сиропа");
assert.equal(rowLabel(resolveRow(honeyRow, cat, {alts:{honey:"sugar"}}), honeyRow, cat, {lang:"en", system:"metric"}), "14 g sugar");
assert.equal(rowLabel(resolveRow(honeyRow, cat, {alts:{honey:"bacon"}}), honeyRow, cat, {lang:"en", system:"metric"}), "15 g honey"); // unknown alt ignored
const pod = {id:"vanilla-pod", qty:0.5, unit:"pod"};
const ext = resolveRow(pod, cat, {alts:{"vanilla-pod":"vanilla-extract"}});
assert.equal(ext.unit, "tbsp"); assert.equal(ext.qty, 0.5);                     // Review Focus 3
assert.equal(prepText({prep:{ru:"Смешайте с водкой, {honey:ins} и соком."}}, cat, {alts:{honey:"agave-syrup"}}, "ru"), "Смешайте с водкой, сиропом агавы и соком.");
assert.equal(veganStatus({ingredients:[{id:"vodka",qty:500,unit:"ml",role:"base"},honeyRow]}, cat), "can-be-vegan");
assert.equal(veganStatus({ingredients:[{id:"vodka",qty:500,unit:"ml",role:"base"},{id:"sugar",qty:50,unit:"g"}]}, cat), "vegan");
assert.equal(rowLabel(resolveRow({id:"mandarin",qty:[3,4],unit:"pc"},cat,{}),{id:"mandarin",qty:[3,4],unit:"pc"},cat,{lang:"ru",system:"metric"}), "3–4 мандарина");
```

- [ ] **Step 2:** Run `node --test scripts/test_text.mjs` — FAIL.
- [ ] **Step 3:** Implement `subs.mjs` and `text.mjs`; add the catalogue name fields the tests need.
- [ ] **Step 4:** Run `node --test scripts/test_text.mjs scripts/test_ingredients.mjs` — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Render ingredient rows, substitutes and vegan status".

---

### Task 5: Migrate the recipes to structured rows

**Files:**
- Create: `scripts/fixtures/ingredient-text-v1.json`, `scripts/test_recipes_text.mjs`
- Modify: `site/recipes.json`, `scripts/test_catalogue.py`, `docs/adding-recipes.md`, `.github/workflows/pages.yml`

**Interfaces:**
- Consumes: `resolveRow`, `rowLabel`, `prepText`, `veganStatus` (Task 4).
- Produces: every recipe's `ingredients` is an array of rows `{id, qty, unit, text?, role?, optional?, stage?, alts?}`; recipe-level `frozen` removed; `prep` uses `{id:case}` tokens where a substitutable ingredient is named (honey in horseradish, pepper, ginger-lemon, raspberry; lemon juice in horseradish, mint-lime).

Rows with syrup or caramel added after straining get `stage: "finish"`: limoncello sugar and water; coconut sugar and water; cacao sugar, water and salt; herbal caramelized sugar. Unmeasured rows (pinch of salt, small piece of zest) use `unit: "pinch"`/`"strip"` with `measure:"taste"` on the row.

- [ ] **Step 1:** Capture the fixture before touching data: write `scripts/fixtures/ingredient-text-v1.json` = `{slug: {ru:[…], en:[…]}}` copied from the current `recipes.json`, plus `changes: {slug: {lang: {index: {to, why}}}}` listing intentional differences (at least: cherry en index 1 → "300 g pitted sour cherries", why "sweet vs sour"; milkshake "0.125 tsp xanthan gum" → "⅛ tsp xanthan gum", why "spoon fractions").
- [ ] **Step 2: Write the failing test** `scripts/test_recipes_text.mjs`:
  - `as written, metric, every row renders exactly the v1 text` — for each recipe/lang/index: `rowLabel(resolveRow(row,cat,{}),row,cat,{lang,system:"metric"})` equals the fixture string or its listed `changes[...].to`.
  - `every row id exists in the catalogue; exactly one base row per infusion; ru and en render the same number of rows`.
  - `vegan status`: horseradish, pepper, ginger-lemon, raspberry → `"can-be-vegan"`; all other 29 → `"vegan"`.
  - `prep renders without leftover tokens in both languages, with and without every vegan substitute`.
- [ ] **Step 3:** Run it — FAIL (old string format).
- [ ] **Step 4:** Migrate `site/recipes.json` (a one-off script in the scratchpad; review the diff by hand). Update `scripts/test_catalogue.py`: drop `ingredients[l]` length and `frozen` checks, keep counts/temps; frozen-capable recipes now = recipes with a row whose ingredient has `forms.frozen`, same eight slugs.
- [ ] **Step 5:** Run `node --test scripts/test_recipes_text.mjs scripts/test_text.mjs` and `python scripts/test_catalogue.py` — PASS.
- [ ] **Step 6:** Rewrite `docs/adding-recipes.md` §2 for the row format (fields above, finish stage, taste rows, prep tokens, `ingredients.json` entries for new ingredients, the sweet/sour cherry rule, removal of the `honeyAmounts` and `frozen` instructions); add the new test to `pages.yml`; commit "Migrate recipes to structured ingredient rows".

---

### Task 6: Fill calculation

**Files:**
- Create: `site/fill.mjs`
- Test: `scripts/test_fill.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Consumes: `resolveRow` (Task 4), `profileVolume`, `customJar` (Task 1).
- Produces:
  - `computeBatch({recipe, cat, jar, headspace, choices}) -> {k, limit, usableMl, rows, liquorMl, finishedMl, solidsShare}` — `jar` is a preset/custom jar object or `null` for «Как в рецепте» (`k = 1`, `limit: "as-written"`); `rows[i] = resolveRow(...)` with `qty` multiplied by `k`; `limit` is `"infuse"|"finish"|"solids"|"as-written"`; `finishedMl` is `[lo, hi]` or `null` when the recipe has no finish rows; `solidsShare` = true solid volume / usable.
  - `displacedMl(row, cat) -> number` (upper end of the range; taste rows 0; count rows via `gPerPiece × mlPerG`; spoons via `gPerTsp × mlPerG` or ml for liquids).
  - `bottleSplit(ml) -> {size, count, rem} | null` — sizes `[500, 700, 750, 1000, 1750]`; for each size with `count = floor(ml/size) ≥ 1`, `rem = ml − count·size`; choose the smallest `rem`, tie → larger size; `null` below 500 ml; `rem < 10` → 0.

Formula (spec "Calculation"): `usable = brim × (1 − headspace)`; `occupied` = Σ infuse rows displaced; `occupiedFinish` = liquor + infuse rows of kind `liquid`/`dissolves` + finish rows; `solidsTrue` = Σ infuse rows of kind `solid`; `k = min(usable/occupied, brim/occupiedFinish, 0.6·usable/solidsTrue)` (skip terms whose denominator is 0).

- [ ] **Step 1: Write the failing tests:**

```js
const ball = jars.find(j => j.id === "ball-wm-64");
const b = computeBatch({recipe: bySlug("blueberry"), cat, jar: ball, headspace: 0.05, choices: {}});
assert.ok(Math.abs(b.liquorMl - 1110) < 15); assert.equal(b.limit, "infuse");
const l = computeBatch({recipe: bySlug("limoncello"), cat, jar: ball, headspace: 0.05, choices: {}});
assert.equal(l.limit, "finish"); assert.ok(Math.abs(l.liquorMl - 1184) < 20);
assert.ok(l.finishedMl[1] <= 1956 * 1.001 && Math.abs(l.finishedMl[0] - 1763) < 25);
assert.equal(computeBatch({recipe: bySlug("blueberry"), cat, jar: null, headspace: 0.05, choices: {}}).k, 1);
assert.deepEqual(bottleSplit(1110), {size: 1000, count: 1, rem: 110});
assert.equal(bottleSplit(400), null);
```
  - `never overflows`: for every infusion × every preset and custom 250/5000 ml × headspace 0, 0.05, 0.3 × each single substitute choice: `occupied·k ≤ usable + 0.5`, `occupiedFinish·k ≤ brim + 0.5`, `solidsTrue·k ≤ 0.6·usable + 0.5`, all row quantities finite and > 0.
  - `apple-cinnamon solids share in the 64 oz at 5 % is between 0.45 and 0.55`.
  - `non-finite jar volume is rejected`: `computeBatch` with `customJar(NaN)` throws a `RangeError` (Review Focus 4; the 100–10 000 ml clamp itself is tested in Task 7).
  - `vanilla extract substitute changes the unit and still scales`: coffee-vanilla with `alts:{"vanilla-pod":"vanilla-extract"}` → that row has `unit:"tbsp"` and `qty ≈ 0.5·k`.
- [ ] **Step 2:** Run `node --test scripts/test_fill.mjs` — FAIL.
- [ ] **Step 3:** Implement `site/fill.mjs`.
- [ ] **Step 4:** Run `node --test scripts/test_fill.mjs` — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Compute jar fill with infusion, finish and packing limits".

---

### Task 7: Preferences and URL state

**Files:**
- Create: `site/prefs.mjs`
- Test: `scripts/test_prefs.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Produces:
  - `DEFAULTS = {units: "metric", jar: "ball-wm-64", headspace: 5}`
  - `loadPrefs(storage, search, jarIds, slug) -> {units, jar, customMl, headspace, choices}` — `storage` is a `localStorage`-like object (may throw), `search` the `location.search` string. Precedence: URL > stored > defaults. `jar` ∈ jar ids ∪ `"recipe"` ∪ `"custom"`; `customMl` clamped to 100–10 000; `headspace` integer clamped 0–30; units ∈ `SYSTEMS`.
  - `savePrefs(storage, prefs, slug) -> void` — writes `{v:1, units, jar, customMl, headspace, recipes:{[slug]:{alts, forms}}}`; swallows storage errors.
  - `prefsToSearch(prefs, current) -> string` — keeps other params (`lang`, `recipe`, `view`, `q`, `temp`), sets `jar` (`custom:<ml>` for custom), `head`, `units`, `alt=<id>:<to>,…`, `form=<id>:frozen,…`; drops legacy `ml`, `vegan`, `vopts`.

- [ ] **Step 1: Write the failing tests:** round trip through a fake storage; URL beats storage; junk inputs (`jar=nope`, `head=-5` → 0, `head=999` → 30, `head=abc` → stored/default, `units=imperial` → default, `alt=honey:bacon` kept only if the caller's catalogue knows it — prefs keeps syntactically valid pairs, `resolveRow` ignores unknown ones); storage whose `getItem` throws → defaults; stored JSON `"{"` → defaults; stored `v:2` → defaults; `jar=custom:50` → `customMl 100`; legacy `?ml=1000&vegan=1&vopts=2:maple` → defaults and those params removed by `prefsToSearch`.
- [ ] **Step 2:** Run `node --test scripts/test_prefs.mjs` — FAIL.
- [ ] **Step 3:** Implement `site/prefs.mjs`.
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Remember calculator choices in storage and URL".

---

### Task 8: Jar drawing

**Files:**
- Create: `site/jar-view.mjs`
- Test: `scripts/test_jar_view.mjs`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Consumes: `radiusAt`, `depthForHeadspace`, `profileVolume` (Task 1); `formatNumber` (Task 2).
- Produces: `jarSvg(jar, headspace, {lang, size: "mini"|"full", units}) -> string` — inline SVG markup (no external refs), the current line at `headspace`, its depth below the rim (cm, plus inches when `units === "us"`) and the volume under it; `size: "full"` adds the reference lines 1, 2, 5, 10, 25 % with labels, like `.image-work/jar-headspace-64oz.svg`. Custom jars: no depth labels (`jar.custom`), only % and ml.

- [ ] **Step 1: Write the failing tests:** output starts with `<svg` and has a `viewBox`; mini for `ball-wm-64` at 5 % contains `2,2 см` (ru) and `1858 мл`; full contains five reference labels `1 %`…`25 %`; custom jar output contains no `см`; no `<script`, `href`, or `on` attributes.
- [ ] **Step 2:** Run `node --test scripts/test_jar_view.mjs` — FAIL.
- [ ] **Step 3:** Implement `site/jar-view.mjs` (port the prototype's drawing: glass walls, threads, liquid fill below the line; colors from the site palette `--ink #252822`, `--line #ded7cb`, `--green #3e5546`).
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** Add to `pages.yml`; commit "Draw jars with headspace lines".

---

### Task 9: Recipe page — jar, headspace, rows and units

**Files:**
- Modify: `site/app.js`, `site/index.html`, `site/style.css`, `scripts/version_assets.py`, `scripts/test_ui.mjs`, `scripts/test_styles.py`, `scripts/test_pwa.mjs`, `.github/workflows/pages.yml`
- Delete: `site/proportions.mjs`, `scripts/test_proportions.mjs`

**Interfaces:**
- Consumes: Tasks 1–8. `app.js` fetches `recipes.json`, `photos.json`, `ingredients.json`, `jars.json` (all with `?v=` like today).

What changes:
- Header: units switch next to RU/EN — three `<button>`s `#units-metric`, `#units-us`, `#units-cups` with `aria-pressed`, labels «г/мл», «US», «чашки» / "g/ml", "US", "cups".
- Ingredient panel (infusions): replaces `calculator()`/`wireCalculator()`. Jar `<select id="jar">` (first «Как в рецепте (500 мл водки)» / "As written (500 ml vodka)", then presets in `jars.json` order, then «Своя банка…» / "Custom jar…"); `<input id="custom-ml" type="number">` shown for custom (in ml, or fl oz in US); headspace `<input id="headspace" type="range" min="0" max="30" step="1">` with marks 1, 2, 5, 10, 25 and the mini drawing beside it (button opens a `<dialog>` with the full drawing). «Как в рецепте» hides the headspace row and drawing.
- Under the controls: vodka line with `formatBottles` ("1 л + 110 мл"); for finish recipes «Готовый напиток 1,76–1,96 л» / "Finished drink 1.76–1.96 L"; when `limit === "solids"` the message «Банку ограничивает объём фруктов — уложите плотнее, нарежьте мельче или возьмите банку больше» / "The fruit limits this jar — pack it tighter, cut smaller pieces or use a bigger jar"; when headspace < 5 % a hint «Для sous vide оставьте не меньше 5 %: при нагреве жидкость расширяется примерно на 3 %» / "For sous vide leave at least 5 %: the liquid expands by about 3 % when heated".
- Rows: `<span class="ingredient-icon" aria-hidden="true">emoji</span>` before the checkbox text, or `<img class="ingredient-icon" src="./icons/ingredients/<id>.svg" alt="" width="20" height="20">` when the catalogue entry has `svg: true` (emoji stays the fallback on image error); text from `rowLabel` for the batch rows.
- Catalogue search text: built from `rowLabel` of as-written metric rows in both languages.
- Cold milkshake: same row rendering with `k = servings / 2`, units switch applies, no jar.
- `scripts/version_assets.py`: rewrite `?v=` inside every `.js`/`.mjs` under `site/` plus `index.html` and `manifest.webmanifest` (not a fixed list).
- `scripts/test_pwa.mjs`: add `".svg": "image/svg+xml"` to its content-type map.
- Remove the slider strings, `proportions.mjs` import and its test from `pages.yml`.

- [ ] **Step 1: Update `scripts/test_ui.mjs`** (keeps its loops over Chromium/WebKit and widths 320–1280): on `?recipe=blueberry&lang=ru` with empty storage the jar select shows `ball-wm-64`, the vodka row matches `/^11\d0 мл водки/`; selecting `recipe` shows "500 мл водки (40%)" and hides `#headspace`; selecting `jar-1l` and pressing `End` on `#headspace` changes the vodka amount; clicking `#units-us` makes the vodka row match `/fl oz/`; after `page.reload()` the jar and units are unchanged; `assertWholeLabels` runs on the new controls (add `#jar`, `.headspace-row label`, `.ingredient-icon` to its selectors); mark labels don't overlap (reuse the gap check on `.headspace-marks span`); milkshake checks stay as they are. Update `scripts/test_styles.py` markers to the new markup (drop vegan-switch markers; require `.headspace-row`, `.ingredient-icon`, `#units-metric`).
- [ ] **Step 2:** Run `python scripts/test_styles.py` — FAIL (markers missing). (Playwright runs only in CI.)
- [ ] **Step 3:** Implement the UI, CSS (compact at 320 px; no horizontal scroll), header switch, version_assets change; delete `proportions.mjs` and its test.
- [ ] **Step 4:** Run `python scripts/test_styles.py`, `node --input-type=module --check < site/app.js`, `node --test scripts/test_fill.mjs scripts/test_prefs.mjs scripts/test_jar_view.mjs`; then check in the browser pane (`preview_start` "site") at 320, 375 and 1280 px: blueberry, limoncello, apple-cinnamon, milkshake, custom jar 750 ml.
- [ ] **Step 5:** Commit "Jar-first ingredient panel with units switch".

---

### Task 10: Substitutes, forms, vegan badge and persistence on the page

**Files:**
- Modify: `site/app.js`, `site/style.css`, `scripts/test_ui.mjs`, `scripts/test_styles.py`, `README.md`, `.github/workflows/pages.yml`
- Delete: `site/vegan.mjs`, `scripts/test_vegan.mjs`

**Interfaces:**
- Consumes: `rowAlternatives`, `resolveRow`, `veganStatus`, `prepText` (Task 4); `loadPrefs`, `savePrefs`, `prefsToSearch` (Task 7).

What changes:
- Rows with `forms.frozen`: a two-button segmented control «свежие | замороженные» / "fresh | frozen" (`role="radiogroup"`); choosing frozen re-renders and shows the existing frozen-berry step in the instructions (today shown for every `frozen` recipe; now only when a frozen form is chosen).
- Rows with alternatives: compact `<select data-alt="<sourceId>">` with «как в рецепте» first, then the substitutes; the chosen substitute's note below the row. Changing it recomputes all rows (fill changes) and the prep text.
- Vegan badge in the panel heading: «Веганский» / "Vegan" or «Можно веганским» / "Can be vegan" with a hint naming the row to switch («замените мёд» / "swap the honey"); one line in the scaling help: «Водку и сахар считаем веганскими; если вы избегаете сахара, очищенного костяным углём, выберите свекловичный.» / "Vodka and sugar count as vegan; if you avoid bone-char refined sugar, pick beet sugar."
- Remove the vegan switch, `veganMode`, `vegan`/`vopts` URL handling and `vegan.mjs`.
- Persistence: load with `loadPrefs` on render, save with `savePrefs` and `history.replaceState(null, "", prefsToSearch(...))` on every change; internal links keep `lang` only (not jar/units — those come from storage).
- README: describe the jar calculator, units and substitutes instead of the slider and vegan mode.

- [ ] **Step 1: Extend `scripts/test_ui.mjs`:** horseradish shows «Можно веганским»; choosing `maple-syrup` on the honey row at «Как в рецепте» shows "21 г кленового сиропа" and the prep contains «кленовым сиропом»; blueberry shows «Веганский» and no alternative select on the berry row, but the fresh/frozen control; choosing frozen shows the frozen step, fresh hides it; reload keeps the frozen choice; a URL `?recipe=horseradish&alt=honey:agave-syrup` overrides storage; legacy `?recipe=horseradish&ml=1000&vegan=1` opens without errors and the URL loses `ml` and `vegan`. Update `scripts/test_styles.py` markers (segmented control, alt select).
- [ ] **Step 2:** Run `python scripts/test_styles.py` — FAIL.
- [ ] **Step 3:** Implement; delete `vegan.mjs` and `test_vegan.mjs`, remove them from `pages.yml`.
- [ ] **Step 4:** Run `python scripts/test_styles.py`, `node --input-type=module --check < site/app.js`, `node --test scripts/test_text.mjs scripts/test_prefs.mjs`; check horseradish, raspberry, cherry (sweet-cherry note), coffee-vanilla (extract) and blueberry (frozen) in the browser pane at 320 and 1280 px.
- [ ] **Step 5:** Commit "Substitutes, fresh/frozen forms, vegan badge and remembered choices".

---

### Task 11: Full verification

**Files:** none new (fix whatever fails).

- [ ] **Step 1:** Run the full suite the way CI does: `python scripts/test_catalogue.py`, `python scripts/test_styles.py`, `node --input-type=module --check < site/app.js`, `node --test scripts/test_jar.mjs scripts/test_units.mjs scripts/test_ingredients.mjs scripts/test_text.mjs scripts/test_recipes_text.mjs scripts/test_fill.mjs scripts/test_prefs.mjs scripts/test_jar_view.mjs`; confirm `pages.yml` runs exactly these. Report counts.
- [ ] **Step 2:** `GITHUB_SHA=0123456789ab python scripts/version_assets.py` on a scratch copy of `site/` and confirm every `./*.mjs` import inside every module got `?v=0123456789ab` and `sw.js` lists `ingredients.json` and `jars.json`.
- [ ] **Step 3:** Browser pane pass on all 33 recipes in ru at 375 px with the default jar: no console errors, no `NaN`/`undefined`/`{` in rendered rows or prep.
- [ ] **Step 4:** Report to the owner: what changed, test counts, anything left (SVG icons per `docs/ingredient-icons/README.md`). Push / PR / merge only on the owner's request.
