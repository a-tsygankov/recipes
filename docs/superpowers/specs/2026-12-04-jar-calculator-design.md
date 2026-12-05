# Jar-based calculator, structured ingredients and substitutions

Status: approved by the owner (2026-12-05).

## Intent

Today the proportion calculator scales a recipe from the amount of vodka (a 7-step slider, 250 ml to 1.75 L),
and ingredients are free text that a regex rescales. The owner infuses in real jars — a Ball wide-mouth 64 oz
half-gallon — and wants to start from the jar: pick the jar, say how much room to leave at the top, and get
every amount, vodka included, sized to fill it. Amounts should read naturally in metric, US customary or cup and
spoon measures; fresh and frozen fruit, and substitutes such as bottled lemon juice or agave instead of honey,
should change the amounts the way they really behave. Choices should be remembered between visits.

## Goals

1. **Jar first.** The user picks a jar (preset or custom volume), then the free space at the top (headspace, %).
   The calculator fills the space under that line with the recipe's mixture: liquor + solids + dissolved sugar.
2. **Jar illustration in the UI.** The selected jar is drawn with a line at the chosen headspace, the depth of
   that line below the rim (cm / in) and the volume under it, like the diagram in
   `.image-work/jar-headspace-64oz.svg`. Reference lines at 1, 2, 5, 10 and 25 % are available as help.
3. **Structured ingredients** with a small emoji icon per ingredient (SVG icons later, see
   `docs/ingredient-icons/README.md`).
4. **Units switch:** metric · US · cups & spoons, easy to reach, remembered.
5. **Per-ingredient conversions:** weight ↔ volume, pieces, fresh vs frozen.
6. **Substitutions for any ingredient**, each with its own conversion (sweetness, strength, form), so picking one
   recomputes its amount and the jar fill. This replaces the vegan toggle.
7. **Vegan marking** per recipe; vodka and sugar count as vegan. A recipe that is vegan as written shows no vegan
   controls at all.
8. **Remember choices** between visits (units, jar, headspace, and per-recipe substitutions and forms).

## Non-goals

- Cross-ingredient adjustment (e.g. sweetened coconut lowering the sugar row). Substitutes carry a note instead.
- Brewing chemistry: ABV of the result, extraction speed, sugar-to-taste advice beyond the recipe's own ranges.
- Accounts or sync between devices. Storage is per browser.
- Changing temperatures, times, photos or the catalogue/temperature pages.
- Scaling the cold milkshake by jar: it keeps its servings selector (it gets structured ingredients and units).

## Anti-goals (would make this a failure even if it works)

- Amounts that look precise but overflow the jar or leave fruit uncovered. Fill math must be conservative.
- A crowded ingredient panel on a 320 px phone. Controls stay as compact as today's slider row.
- Russian text with broken grammar ("3 мандарин", "с водкой, мёд").
- Silent data drift: a recipe whose structured data and text disagree.

## Decisions

Owner decided: approach 2 (structured data, not a jar multiplier on top of text); start from the jar volume, then
headspace %; the jar illustration is part of the UI; remember choices; per-recipe vegan property with vodka
treated as vegan; no vegan switch when the recipe is already vegan; substitutions recompute proportions and may
replace the vegan switch entirely; emoji icons now, SVG later by another agent; a jar selector with the owner's
Ball wide-mouth 64 oz as the default.

Builder/agent calls (owner can override): see "Calls made by the designer" at the end.

## Approaches considered

1. **Jar multiplier over text.** Add a jar mode that computes one factor `k = usable / occupied` from a
   hand-entered "occupied ml per batch" number per recipe and keeps the regex scaler. Cheap, but cannot switch
   units, show cups, handle fresh/frozen or substitutes with different densities. Rejected by the owner.
2. **Structured ingredients + ingredient reference table (chosen).** Every recipe row says what it is, how much
   and in which unit; a shared table knows each ingredient's densities, pieces, forms and substitutes. Text is
   generated. Costs a one-time migration of 33 recipes in two languages.
3. **Hybrid:** keep text but add a parallel `amounts` array. Two sources of truth that drift — rejected.

## Data model

### `site/ingredients.json` — the ingredient reference (new)

One entry per ingredient id (kebab-case, English, e.g. `blueberry`, `lemon-zest`, `vanilla-pod`, `agave-syrup`).

```json
"blueberry": {
  "emoji": "🫐",
  "svg": false,
  "vegan": true,
  "name": {
    "en": {"one": "blueberry", "other": "blueberries"},
    "ru": {"nom": "черника", "gen": "черники", "acc": "чернику", "ins": "черникой"}
  },
  "measure": "weight",
  "forms": {
    "fresh":  {"gPerCup": 148, "default": true},
    "frozen": {"gPerCup": 155, "note": "frozen"}
  },
  "mlPerG": 0.95,
  "us": "weight+cups",
  "alts": []
}
```

Fields:

- `emoji`: shown before the row now. `svg: true` once `site/icons/ingredients/<id>.svg` exists (then the SVG is
  shown instead; see `docs/ingredient-icons/README.md`).
- `vegan`: false only for animal-derived ingredients (honey; anything else found during migration).
- `name`: display names. English `one`/`other`; Russian cases used by templates (`nom`, `gen`, `acc`, `ins`) and,
  for countable items, plural forms `one`/`few`/`many` of the needed case.
- `measure`: the unit family the recipe uses — `weight` (g), `volume` (ml), `count` (pieces), `taste` (unmeasured:
  "pinch of salt", "small piece of zest"; never scaled, never counted in the fill).
- `forms` (optional): physical forms with their own `gPerCup` (and `gPerPiece` where relevant). Fresh vs frozen
  have the same fruit content by weight; they differ by volume per cup and by preparation (frozen-berry step).
- `gPerCup`, `gPerTbsp`, `gPerTsp`, `gPerPiece`, `mlPerPiece`: conversions; only those that make sense.
- `mlPerG` (or `mlPerPiece` for count items): how much the level in the jar rises per gram once the ingredient is
  in the liquid ("displacement"). Liquids: 1 ml per ml. Dissolved sugar ≈ 0.63 ml/g. Fresh fruit ≈ 0.95 ml/g.
  Values come from the research file (below); unsourced ones are marked in the table as estimates.
- `us`: how US mode shows it — `weight` (oz/lb), `weight+cups` (oz/lb and "about N cups"), `cups` (sugar,
  syrups: cups/tbsp with grams in brackets), `spoons` (tsp/tbsp), `count`.
- `alts`: generic substitutes (see below). Recipes may restrict or extend them.

### Recipe rows in `site/recipes.json` (changed)

`ingredients` becomes one list of row objects shared by both languages (instead of two string lists):

```json
"ingredients": [
  {"id": "vodka", "qty": 500, "unit": "ml", "role": "base"},
  {"id": "blueberry", "qty": 300, "unit": "g",
   "text": {"en": "{q} blueberries or bilberries", "ru": "{q} черники или голубики"}},
  {"id": "sugar", "qty": [50, 80], "unit": "g"},
  {"id": "lemon-zest", "qty": 1, "unit": "strip", "measure": "taste"}
]
```

- `qty`: a number or `[min, max]`. `unit`: `g`, `ml`, `tsp`, `tbsp`, `pc` (pieces) or a named piece unit (`pod`,
  `stick`, `strip`, `leaf`, `sprig`, `pinch`) defined in a small unit table with names and plural forms. Rows the
  recipe measures in spoons (½ tsp coriander, 1 tsp lemon juice) stay in spoons in metric, and outside metric
  scale up to tablespoons and then cups as amounts grow (final review); their
  displacement uses `gPerTsp`/ml per tsp.
- `text` (optional): a template overriding the ingredient's default label. Placeholders: `{q}` amount with unit
  in the active unit system, `{n}` the bare number, `{pl:a|b|c}` plural form chosen by the number (ru:
  one|few|many, en: one|other). Without `text`, the label is built from `name` and the unit.
- `role`: `base` for the liquor (exactly one per infusion). `optional: true` for "(optional)" rows.
- `stage`: `infuse` (default) or `finish` (added after straining, e.g. limoncello syrup water and sugar). Finish
  rows scale with the recipe and count toward the finished-drink check (see Calculation).
- `alts` (optional): substitutes allowed for this row (ids into the ingredient's `alts`, plus row-specific ones),
  in display order. Example: raspberry's sweetener row lists `sugar` first (the recipe says "honey or sugar").
- Existing `frozen: true` on the recipe becomes `forms` on the fruit ingredient; the recipe-level flag is removed.

Recipe-level: `vegan` is derived, not stored: a recipe is **vegan** when every default row's ingredient is vegan;
**can be vegan** when each non-vegan row has a vegan substitute; otherwise not vegan. A test asserts the derived
status of every recipe against an expected list, so a data change that flips it fails loudly. (The owner asked
for an `isVegan`-like field; deriving it keeps one source of truth. If a stored field is preferred, the test
checks it against the derived value instead.)

`prep` keeps free text but references switchable rows by token so substitutions read correctly:
`"Смешайте с водкой, {honey:ins} и соком"` → `…с водкой, сиропом агавы и соком`. Token = the row's original
ingredient id + Russian case (`nom|gen|acc|ins`) or English form (`one|other`). Tokens resolve to the chosen
substitute's name.

### Substitutes

An entry in `alts` says what replaces what and how to convert:

```json
"honey": {"alts": [
  {"to": "agave-syrup", "factor": 1.0, "basis": "sweetness"},
  {"to": "maple-syrup", "factor": 1.4, "basis": "sweetness"},
  {"to": "sugar", "factor": 0.9, "basis": "sweetness"}
]}
```

`factor` multiplies the original amount; if the substitute is measured in another unit, `unit` gives it
(e.g. vanilla pod → `vanilla-extract`, `factor: 3`, `unit: "tsp"` per pod). Each substitute has a short note
(ru/en) shown under the row when chosen. Values from `docs/ingredient-data.md` §4:

| Original | Substitutes |
|---|---|
| honey | agave syrup ×1.0, maple syrup ×1.4, sugar ×0.9 (by weight, equal sweetness; honey ≈ 0.87, agave ≈ 0.90, maple ≈ 0.60 of sugar per gram) |
| sugar | cane sugar, brown sugar, beet sugar ×1.0 (brown adds molasses flavor) |
| fresh lemon / lime juice | bottled 100 % juice ×1.0 by volume (note: ~25 % less acid, flatter); citric acid 0.05 g per ml of juice (pure acid, no aroma); crystallized lemon: 2 packets per tbsp of juice |
| fresh citrus zest | dried peel: 1 g per 5 g fresh (1 tsp per 1 tbsp); more bitter |
| fresh ginger | dried ginger pieces: 1 g per 4 g fresh; sharper, earthier |
| vanilla pod | vanilla extract 1 tbsp per pod; vanilla paste 1 tbsp per pod (extract adds ~35 % alcohol) |
| fresh herbs (basil, mint, dill, rosemary) | dried, fresh : dried by weight basil 9:1, mint and dill 5.5:1, rosemary 3:1 (1 tsp dried per 1 tbsp fresh) |
| fresh apricots | dried apricots ×⅓ as the recipe says (300 g or 100 g); note: that is ~1.7× more fruit than fresh, richer and sweeter |
| loose Earl Grey | tea bags, 1 bag ≈ 2 g ≈ 1 tsp loose; steep shorter |
| fresh berries / cherries | frozen — a *form*, not a substitute: same weight, different cups and prep |
| sour cherry (вишня) | sweet cherry (черешня) ×1.0; note: sweeter (+4 g sugar per 100 g) and half the acid — take sugar at the lower end, optionally 1–2 tsp lemon juice per 300 g |

**Sweet vs sour cherry.** They are separate ingredients: `sour-cherry` (вишня; Montmorency, Morello) and
`sweet-cherry` (черешня; Bing, Rainier). The word "cherry" is ambiguous: in English sources it usually means sweet
cherries, in Russian «вишня» means the sour one. When a recipe is taken from a source, the ingredient follows the
source's meaning, and the English text names the kind explicitly ("sour cherries"). Recipe 4 (Вишнёвка) uses
sour cherries; its English name became "Sour cherry" (already applied to the current site data).
`docs/adding-recipes.md` gets this rule.

Substitutes change only their own row's amount and the jar fill (via their own `mlPerG`). Ground spices that
cloud an infusion (cinnamon, ginger) are not offered.

### `site/jars.json` — jar presets (new)

```json
{"id": "ball-wm-64", "name": {"en": "Ball wide mouth 64 oz (½ gal)", "ru": "Ball, широкое горло, 64 oz (½ галлона)"},
 "nominalMl": 1893, "profile": {"neckR": 3.8, "neckH": 2.0, "shoulderH": 3.0, "bodyR": 5.5, "depth": 22.3, "corner": 0.9}}
```

The inner profile (cm, from the rim down) drives both the volume and the drawing; brimful volume is computed from
it. The 64 oz profile above is calibrated to the researched dimensions (232 mm tall, 114–117 mm body, 76 mm
opening) and gives ≈ 1.96 L brimful, with the nominal 64 oz level ≈ 1.4 cm below the rim; the best published
estimate is 1.93–1.98 L, so the help text suggests weighing the jar full of water once. Presets: Ball wide mouth
64 oz (default); Ball regular half-pint, pint and quart and wide pint and quart (brimful from Uline/Fillmore
spec sheets); Ball wide 24 oz and 1 gallon with estimated brimful volumes, marked as estimates (owner asked for
the typical American jars). Also standard glass twist-off jars **0.5 L, 1 L and 3 L** (the common Russian/European
sizes; owner decided): brimful 560, 1060 and 3200 ml (the calibrated 3 L profile gives 3204 ml), heights 117/161/235 mm, bodies 88/104/153 mm (GOST
5717.2-2003); shoulder shape is approximate.
**Custom jar:** the user enters the brimful volume (help text: fill with water to the rim and measure, or take
the label volume +5–9 %); it is drawn as a generic jar with % and ml only, no depths.

**«Как в рецепте» (as written)** is the first entry of the selector (owner decided): `k = 1`, i.e. 500 ml of
vodka and the recipe's own amounts, no jar, no headspace control and no drawing; units, forms and substitutes
still work (a substitute changes its own row only). The default for a visitor with no stored choice stays Ball
wide mouth 64 oz, the owner's jar (designer's call); the choice is remembered, so other visitors pick once.

## Calculation

```
qty'           = qty × substitute factor                      (ranges: the upper end, see below)
usable         = brimMl × (1 − headspace)
occupied       = Σ infuse rows   qty' × mlPer(unit)            (level while infusing)
occupiedFinish = liquor + dissolved/liquid infuse rows + finish rows   (level after straining and adding syrup)
solidsTrue     = Σ undissolved solid rows   qty' × mlPerG      (true volume of the pieces)
k              = min(usable / occupied, brimMl / occupiedFinish, 0.6 × usable / solidsTrue)
shown          = qty' × k for every row (both ends of ranges); taste rows unchanged
```

- **Measured volume is not effective volume.** A cup of berries or slices is mostly fruit plus air gaps; in the
  jar the liquid fills those gaps. The fill therefore never uses cup volumes: a solid raises the level only by its
  own (true) volume, `g × mlPerG` (≈ 0.95 ml/g for fruit). Cup weights (`gPerCup`) are used only to *display*
  amounts in US/cups mode ("665 g ≈ 4½ cups").
- **Second limit — the pieces must fit under the line.** Solid pieces can't fill a space completely: randomly
  packed pieces take at most ~60–65 % of the space they sit in (loosely poured into a cup, often only 45–60 %).
  So the true volume of the solids must not exceed **60 %** of the space under the line, otherwise pieces stick
  out of the liquid however they are pressed — the third term of `k`; `solidsTrue` counts undissolved solids
  only (not sugar, honey or liquids). When the cap applies the
  panel says so («банку ограничивает объём фруктов — уложите плотнее, нарежьте мельче или возьмите банку
  больше»). Today no recipe reaches it in the Ball 64 oz at 5 % (apple-cinnamon is highest: solids ≈ 50 % of the
  space). The 60 % packing limit is a designer's estimate (random close packing of spheres is 64 %).
- Ranges count at their **upper end**, so any amount inside the shown ranges fits under the chosen line
  (designer's call).
- **The finished drink must fit too** (owner decided). Finish rows (syrup or caramel added after straining:
  limoncello, coconut, cacao, herbal) go back into the same jar once the solids are strained out. The chosen
  headspace applies **only while infusing**; after straining the finished drink only has to fit in the jar up to
  the rim: `occupiedFinish` (strained solids excluded) ≤ `brimMl`, the second term of `k`. For limoncello in the
  Ball 64 oz at 5 % this gives ≈ 1.18 L vodka and zest of ≈ 12 lemons; with the upper end of the syrup range the
  finished drink fills the jar to the rim (≈ 1.96 L), with the lower end ≈ 1.76 L. The panel shows the
  finished volume for recipes with finish rows («готовый напиток 1,76–1,96 л»). Liquid absorbed by dried fruit,
  coffee or coconut is ignored (it only makes the yield smaller).

- The base liquor's displayed amount is `500 × k` ml. Also show it as bottles: "1 L + 180 ml" / "1¼ bottles of
  1 L" — the nearest whole-bottle combination from 0.5/0.7/0.75/1/1.75 L (rule in the plan).
- Optional rows count toward `occupied` (conservative: the jar never overflows if they are added).
- Fruit floating, air between pieces and foam are ignored; the user picks headspace for that. Show a hint when
  headspace < 5 %: sous vide warms 40 % ABV by ~35 °C, which expands it by about 3 %.
- Counted items: show rounded to a sensible step per unit (fruit ½, peppercorns 1, vanilla pod ¼, cinnamon
  stick ½) with the exact value in a tooltip; never round to 0 (minimum one step).
- Milkshake: `k = servings / baseServings`, no jar.

## Units

Global switch in the header next to RU/EN: **g/ml · US · cups**. Formatting rules (all in one module):

| Kind | Metric | US | Cups & spoons |
|---|---|---|---|
| liquor | ml, L from 1000 | fl oz (ml) — "40 fl oz (1180 ml)", since bottles are sold in ml | cups (¼ steps) + fl oz |
| weighed solids | g | oz below 1 lb, "1 lb 9 oz" above; `weight+cups` adds "≈ 4¾ cups" | cups via `gPerCup` (form-specific) |
| sugar, syrups | g | cups/tbsp, grams in brackets | cups/tbsp |
| spices by weight | g | tsp via `gPerTsp` | tsp |
| pieces | count | count | count |

US cup = 236.6 ml; fractions shown as ⅛ ¼ ⅓ ½ ⅔ ¾. Russian labels: «чашка (240 мл)», «ст. л.», «ч. л.».
Numbers keep the current locale formatting (comma decimals in ru).

## Interface (recipe page, ingredient panel)

Replaces the vegan switch and the volume slider. Sketch on a phone:

```
Ингредиенты                                   [Веганский ✓]
┌─────────────────────────────────────────────────────────┐
│ Банка   [Ball 64 oz, широкое горло ▾]                    │
│ Свободно сверху  ●────────○──────  5 %   [схема банки]   │
│ ≈ 2,2 см от края · под линией 1858 мл                    │
└─────────────────────────────────────────────────────────┘
☐ 🍸 1110 мл водки (40%) · 1 л + 110 мл
☐ 🫐 665 г черники            [свежая | замороженная]
☐ 🍬 110–180 г сахара          [заменить ▾]
☐ 🍋 полоска лимонной цедры
```

- **Jar selector:** a select: «Как в рецепте (500 мл водки)», Ball presets, 0.5/1/3 L jars, «своя банка…»;
  choosing custom reveals a volume input in the active units. «Как в рецепте» hides the headspace row.
- **Headspace:** slider 0–30 % step 1, default 5 %, labelled marks at 1, 2, 5, 10, 25. The mini jar drawing
  next to it (tap → larger view with all reference lines: the help/"справка") moves its line live and states the
  depth below the rim and the volume under the line.
- **Rows:** emoji (or SVG) icon, checkbox, amount text. Rows with forms show a two-option segmented control;
  rows with substitutes show a compact select with the substitute note below when one is chosen. Picking a
  form or substitute recomputes all rows (the fill changes).
- **Frozen step** in the instructions appears when a frozen form is chosen (today it is always shown for
  `frozen` recipes).
- **Vegan badge** in the panel heading: «Веганский» (vegan as written), «Можно веганским» with a one-line hint
  which row to switch (can be vegan), nothing otherwise. One note line in the existing help disclosure: vodka and
  sugar are treated as vegan; people avoiding bone-char sugar can pick beet sugar.
- **Catalogue:** no vegan filter for now: with vodka and sugar vegan and honey always replaceable, every current
  recipe is vegan or can be vegan, so the filter would hide nothing (designer's call; add it when a recipe that
  cannot be made vegan appears).

## Persistence

`localStorage` key `infusion-prefs` (JSON, versioned `{v:1, …}`), no cookies — nothing goes to a server:

- global: `units`, `jar` (preset id or `{custom: ml}`), `headspace`;
- per recipe slug: chosen substitutes and forms, keyed by row ingredient id (not row index, so reordering rows
  doesn't scramble choices).

URL parameters (`jar`, `head`, `units`, `alt`, `form`) make a page shareable and win over stored values; changes
update both. Unknown or stale values are ignored. Legacy `ml`, `vegan`, `vopts` links still open the recipe; the
parameters are ignored. Storage failures (private mode) fall back to defaults silently, as the language setting
does today.

## Code layout

| File | Responsibility |
|---|---|
| `site/ingredients.json`, `site/jars.json` | data (new) |
| `site/recipes.json` | structured rows (migrated) |
| `site/units.mjs` | unit conversion and formatting per system and language |
| `site/fill.mjs` | `occupied`, `k`, scaled rows, bottle split, jar geometry (volume ↔ depth) |
| `site/text.mjs` | templates, Russian/English plural and case handling, prep tokens |
| `site/prefs.mjs` | localStorage + URL read/write |
| `site/jar-view.mjs` | jar SVG drawing (shared by the panel and the help view) |
| `site/app.js` | wiring and rendering; vegan toggle and slider code removed |
| removed | `site/vegan.mjs`, `site/proportions.mjs` |

`scripts/version_assets.py` rewrites `?v=` only inside a fixed file list; it must cover every module that imports
another (simplest: all `.js`/`.mjs` plus `index.html` and the manifest). New JSON files are precached by the
service worker automatically (they are under `site/`); `app.js` must fetch them with versioned URLs like
`recipes.json`.

## Testing

- Data: every row references a known ingredient; every template renders in both languages for 1, 2, 5 and a
  fraction; every infusion has exactly one base row; every ingredient has the conversions its `us` mode needs;
  every `alts` target exists; derived vegan status matches the expected list.
- Fill: the Ball 64 oz model gives brimful 1.96 L ± 1 %, and the 1/2/5/10/25 % depths match the diagram (0.4,
  0.9, 2.2, 3.6, 6.8 cm); the blueberry example (64 oz, 5 %, upper ends of ranges) gives ~1110 ml vodka and
  ~665 g berries; the limoncello example gives ~1.18 L vodka and a finished drink no higher than the rim; jar never
  overflows for any recipe × preset × headspace (property check over all recipes).
- Units: formatting tables for each system and language, fractions, lb/oz, Russian plural forms.
- Prefs: round trip, URL precedence, junk input ignored, storage unavailable.
- UI (Playwright, existing CI): jar select, headspace slider and drawing, substitute select recomputes amounts,
  form switch shows the frozen step, units switch, choices survive a reload, no overlap at 320–1280 px,
  milkshake unchanged.
- Docs: `docs/adding-recipes.md` rewritten for the structured format; README updated.

## Research inputs

Densities, cup weights, piece weights, displacement, jar dimensions and substitution ratios come from a sourced
research note (`docs/ingredient-data.md`, created from the research pass with its sources). Values the research
could not source are marked "estimate" in that file and in a `source` field next to the number in
`ingredients.json` where practical.

## Calls made by the designer

- `localStorage`, not cookies (static site; cookies would only add a server round trip and consent questions).
- Recipe vegan status is derived from ingredients, guarded by a test, instead of a stored flag.
- Sugar counts as vegan like vodka; the "verified vegan" liquor/sugar options are dropped.
- The vegan switch is removed; substitutes cover honey and everything else.
- Default headspace 5 %; slider range 0–30 %.
- Custom jar volume means brimful volume.
- Optional rows count toward the fill.
- Unit modes: metric, US, cups; British imperial is not offered.
- The old 7-step liquor slider is removed; old `?ml=` links open the recipe without it.
- Emoji icons now; SVGs later in `site/icons/ingredients/<id>.svg`.
- Ranges count at their upper end in the fill; pieces may take at most 60 % of the space under the line.
- Recipes with syrup added after straining are sized so the finished drink fits in the same jar up to the rim; the
  headspace applies only while infusing (owner decided).
- Spoon-measured rows stay in spoons in metric; US and cups modes move to tablespoons and cups as amounts grow.
- No catalogue vegan filter until a recipe exists that cannot be made vegan.
- Sweet and sour cherry are separate ingredients; recipe 4 is sour cherry.

## Left to the builder

Exact rounding steps per unit, the bottle-split rule, slider styling, the wording of notes (ru/en), and the
choice of which research-backed jar presets to include.
