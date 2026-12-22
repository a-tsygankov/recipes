# Adding a recipe and its photos

This guide is for any agent (or person) extending Infusion Lab. It covers researching a recipe, writing it in
Russian and English, finding openly licensed photos, checking their relevance and attribution, and publishing.

The site is static and has no build step. Everything a recipe needs lives in these places:

| File | What it holds |
|---|---|
| `site/recipes.json` | Recipe data in both languages (source of truth); ingredients are structured rows |
| `site/ingredients.json` | Ingredient catalogue: names and Russian cases, units, weights, forms (fresh/frozen), substitutes, vegan flag |
| `site/icons/ingredients/<id>.svg` | Ingredient icons (only for a new ingredient, see "Ingredient icons") |
| `site/photos.json` | Photo gallery per recipe: files, kind, author, license, source |
| `site/photos/<slug>/` | Stored images: `<n>.jpg` (≤1200 px) and `<n>-s.jpg` (≤480 px) |

Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`, which runs the tests first.
Commit and push only when the owner asks.

## 1. Research the recipe

1. Search in both languages and compare at least two or three sources. Good queries:
   - RU: `настойка на <ингредиент> рецепт`, `<название>ка домашняя`, `наливка из <ингредиент>`
   - EN: `<ingredient> infused vodka recipe`, `<ingredient> liqueur recipe`, `homemade <ingredient> liqueur`
2. Normalise to the house base: **500 ml of 40% vodka** (500 ml of London dry gin for a gin infusion). Scale every other amount to match and use metric units
   (g, ml, pieces).
3. Pick the **traditional** (cold) infusion time from the sources, for example `7–14 days`.
4. Pick the **sous vide** temperature and time by analogy with the existing groups. These values are
   extraction estimates, not safety schedules, so never present them as validated:

   | °C | Typical use | Existing examples |
   |---|---|---|
   | 45 | Delicate fresh herbs and vegetables, roots | mint-lime, cucumber-dill, horseradish |
   | 50 | Fresh soft fruit, berries, citrus flesh, tea, chili | mandarin, raspberry, blueberry, pepper, ginger-lemon |
   | 55 | Firm or dried fruit, nuts, whole spices, beans | cherry, plum, quince, coffee-vanilla, juniper |
   | 57 | Citrus peel, coconut | limoncello, coconut |
   | 60 | Wood | oak |

   Using a temperature outside 45/50/55/57/60 also requires the test update in step 3.
5. Write both languages natively; don't translate word for word. Russian names follow the usual pattern
   (`Вишнёвка`, `Сливовая`, `Хреновуха`). Use `ё` where it belongs.

## 2. Add it to `site/recipes.json`

Append an object (keep the array ordered by `id`):

```json
{
  "id": 41,
  "slug": "sea-buckthorn",
  "name": {"ru": "Облепиховая", "en": "Sea buckthorn"},
  "icon": "🟠",
  "color": "#e8902a",
  "temp": 55,
  "hours": [3, 4],
  "regular": {"ru": "10–14 дней", "en": "10–14 days"},
  "ingredients": [
    {"id": "vodka", "qty": 500, "unit": "ml", "role": "base", "text": {"ru": "{q} водки (40%)", "en": "{q} vodka (40% ABV)"}},
    {"id": "sea-buckthorn", "qty": 250, "unit": "g"},
    {"id": "sugar", "qty": [60, 90], "unit": "g"},
    {"id": "lemon-zest", "qty": 1, "unit": "strip", "measure": "taste", "text": {"ru": "полоска лимонной цедры", "en": "strip of lemon zest"}}
  ],
  "prep": {
    "ru": "Разомните ягоды, добавьте сахар и водку.",
    "en": "Lightly crush the berries, add sugar and vodka."
  },
  "photoQuery": "sea buckthorn berries"
}
```

Field rules (the tests in `scripts/` enforce most of them):

- `id`: the next integer. Ids must run 1…N with no gaps.
- `slug`: lowercase `a-z0-9-`, unique and never renamed. It is used in URLs (`?recipe=<slug>`) and in
  `site/photos/<slug>/`.
- `icon`: one emoji. `color`: `#rrggbb`. Both are used by the drawn illustration shown when no photo loads.
- `temp`: one of 45, 50, 55, 57, 60. `hours`: `[min, max]` sous vide hours (`max ≥ min > 0`; equal values are fine).
- `regular`: the traditional infusion time as display text in each language.
- `ingredients`: one list of rows shared by both languages (see below). The page scales the rows to the chosen
  jar and shows them in the chosen units, so write amounts for the 500 ml base recipe.
- `prep`: preparation steps, without the shared cold, sous vide and finishing steps (the page adds those). Name
  switchable ingredients by token (see "Preparation tokens").
- `photoQuery`: a short English phrase for the main ingredient. The image tool uses it as a fallback search.

There is no `vegan` or `frozen` field on an infusion. Both are derived from the catalogue:

- **Vegan status** is computed from the rows: *vegan* when every row's ingredient is vegan, *can be vegan* when
  each non-vegan row (today only honey) has a vegan substitute. The test `vegan status` in
  `scripts/test_recipes_text.mjs` lists the expected status of every recipe; add a honey recipe to its
  `can-be-vegan` list (and update the count of the others).
- **Frozen fruit**: a recipe works with frozen fruit when one of its rows uses an ingredient with a `frozen`
  form (`forms.frozen` in `site/ingredients.json`: cranberry, sour and sweet cherry, blackcurrant, strawberry,
  raspberry, blackberry, blueberry). The page offers fresh/frozen on that row and shows the shared "Frozen
  berries" step (`frozenStep` in `site/app.js`: weigh frozen, skip crushing, add straight from the freezer with
  the juice for the traditional method, thaw in the refrigerator first for sous vide, strain without pressing).
  Don't repeat that advice in `prep`. Add the slug to the expected set in `test_frozen_berry_note` in
  `scripts/test_catalogue.py` and in `frozen-capable recipes` in `scripts/test_recipes_text.mjs`.

### Ingredient rows

```json
{"id": "honey", "qty": [20, 30], "unit": "g"}
```

| Field | Meaning |
|---|---|
| `id` | Ingredient id in `site/ingredients.json` (required). The label, plural forms, units, substitutes and icon all come from it. |
| `qty` | A number or a range `[min, max]` for the 500 ml recipe. Fractions as decimals: `0.5`, `0.25`, `0.125`. |
| `unit` | `g`, `ml`, `tsp`, `tbsp`, `pc` (pieces), or a named piece: `pod`, `stick`, `strip`, `leaf`, `sprig`, `pinch`. Rows measured in spoons stay spoon measures in every unit system: from 3 tsp they read as tbsp, and in the US and cups modes from 4 tbsp as cups. |
| `role` | `"base"` on the liquor row: exactly one per infusion, the first row, `500` `ml` of `vodka` (or `gin` for the gin infusions; the jar select then reads "As written (500 ml gin)"). Cold drinks have none. |
| `stage` | `"finish"` for syrup, caramel or anything else added **after straining** (limoncello sugar and water, cacao sugar, water and salt). Default: infused. Finish rows scale with the recipe and count toward the "finished drink fits the jar" check. |
| `optional` | `true` for an optional row. Say so in the row's `text` too ("(по желанию)" / "(optional)"); when a substitute replaces the row's text, the page appends that marker itself. |
| `measure` | `"taste"` for an unmeasured row: a pinch of salt (`"unit": "pinch"`), a small piece or strip of zest (`"unit": "strip"`). Taste rows never scale and take no room in the jar. |
| `form` | Pins the form of an ingredient with `forms` when the row's text names it, e.g. `"form": "frozen"` for the milkshake's "frozen strawberries". The page then shows no fresh/frozen switch on that row and ignores a stored or linked form choice. Leave it out to let the reader choose (rows whose ingredient has `forms.frozen` get the switch). |
| `alts` | Substitutes offered on this row, in display order. Strings are ids from that ingredient's `alts` in the catalogue (a test fails on any other id); an object `{"to", "factor"?, "unit"?, "note"?, "prep"?, "text"?}` is a row-specific substitute: its fields override the catalogue's substitute to the same `to` (so `{"to": "sweet-cherry", "text": {…}}` keeps the catalogue's factor and note), and without one it needs `factor` and `note`. `text` (both languages) is the row's template while that substitute is chosen. Without `alts` the row offers the catalogue's whole list. |
| `bitter` | `{"ru", "en"}`: when this ingredient turns bitter in this recipe; replaces the catalogue's `when` in the hint (see "Bitterness"). |
| `text` | A template replacing the default label, in both languages (see below). |

**Default label.** Without `text` a row reads "amount + name": `40–70 г сахара` / `40–70 g sugar`, counted
things agree with the number (`3–4 мандарина`, `½ стручка ванили`, `3 black peppercorns`). Use the default
whenever it says what the recipe means.

**Templates.** When the recipe needs other words ("pitted", "fresh", "Zest of 5 lemons", "(optional)"), give
`text` with both `ru` and `en`. Placeholders:

- `{q}` the amount with its unit in the active unit system (`300 г`, `10½ oz (≈ 2 cups)`);
- `{n}` the bare number of a counted row (`5`, `½`, `¼–½`);
- `{pl:one|other}` (en) and `{pl:one|few|many}` (ru) pick the word for the shown number. Russian takes an
  optional fourth form for fractions, which govern the genitive singular:
  `{pl:небольшой чили|небольших чили|небольших чили|небольшого чили}` → `1 небольшой чили`,
  `3 небольших чили`, `¼–½ небольшого чили`.

Examples from the current recipes:

```json
{"id": "sour-cherry", "qty": 300, "unit": "g", "alts": [{"to": "sweet-cherry", "text": {"ru": "{q} черешни без косточек", "en": "{q} pitted sweet cherries"}}], "text": {"ru": "{q} вишни без косточек", "en": "{q} pitted sour cherries"}}
{"id": "lemon-zest", "qty": 5, "unit": "pc", "text": {"ru": "Цедра {n} {pl:лимона|лимонов|лимонов|лимона}", "en": "Zest of {n} {pl:lemon|lemons}"}}
{"id": "vanilla-pod", "qty": 0.5, "unit": "pod", "optional": true, "text": {"ru": "{n} {pl:стручок|стручка|стручков} ванили (опционально)", "en": "{n} vanilla {pl:pod|pods} (optional)"}}
{"id": "salt", "qty": 1, "unit": "pinch", "stage": "finish", "measure": "taste", "text": {"ru": "щепотка соли", "en": "pinch of salt"}}
```

A template is used only while the row shows its own ingredient; when the reader picks a substitute, the row
falls back to the default label of the substitute, unless the row's `alts` object for it brings its own `text`
(the cherry row above keeps "pitted" for sweet cherries). So keep the key fact (amount and ingredient) in the
ingredient itself, not only in the words around it. Write a number into `text` only through `{q}` or `{n}`: a
literal "100 г" would not scale. An alternative ingredient ("300 g fresh apricots or 100 g dried") is a
substitute, not text.

**Sweet and sour cherries.** They are different ingredients: `sour-cherry` (вишня; Montmorency, Morello) and
`sweet-cherry` (черешня; Bing, Rainier). "Cherry" is ambiguous: English sources usually mean sweet cherries,
Russian «вишня» means sour ones. Follow the source's meaning and name the kind in English ("sour cherries").
Recipe 4 (Вишнёвка, "Sour cherry") uses `sour-cherry` and offers `sweet-cherry` as a substitute.

### Bitterness

Ingredients that can turn an infusion bitter carry a marker on the recipe page; hovering or tapping it opens a
hint that says when and how to avoid it. Decide this for **every new ingredient** and check it for **every row of
a new recipe**. `scripts/test_bitter.mjs` fails when an ingredient has no `bitter` key, or when a recipe infuses
longer than an ingredient's limit without its own hint.

1. **Ingredient** (`site/ingredients.json`). Set `"bitter": false` when it does not turn bitter (sugar, juice, most
   berries; heat such as chili is not bitterness). Otherwise:

   ```json
   "bitter": {
     "cause": "time",
     "days": 14,
     "when": {"ru": "Обычно после двух недель.", "en": "Usually after two weeks."},
     "why": {"ru": "Горчит белый слой под цедрой. …", "en": "The white layer under the zest is bitter. …"}
   }
   ```

   - `cause`: `"time"` when it over-extracts (zest, tea, herbs, spices, wood, coffee), `"prep"` when it depends on
     preparation (stones, cores, membranes, burnt caramel). `"prep"` has no `days`.
   - `days`: the limit at room temperature, in days (2 hours = `0.09`). It is not shown; the test compares it with
     the recipe's `regular` time, so keep it in step with `when`.
   - `when`: one short sentence with the time or the condition. `why`: what is bitter and what to do about it.
   - Research the time like the rest of the recipe and record its basis in the "Bitterness" table of
     `docs/ingredient-data.md`. Write "usually" («обычно») unless the recipe or a source gives a firm limit.
2. **Recipe row** (`site/recipes.json`). Add `"bitter": {"ru", "en"}` when the recipe differs from the general time:
   it runs longer than `days`, infuses the ingredient separately, or names its own limit. Say what to do ("take the
   zest out after a week"), agree with `prep`, and mention sous vide if its limit differs. Without a row hint the
   page adds the recipe's sous vide hours itself; with one it does not.
3. **Substitutes** use their own catalogue hint, so give a new substitute its own `bitter` too.

The marker shows on infusions only. Rows with `"stage": "finish"` show it only for `"prep"` causes.

### Preparation tokens

Where `prep` names an ingredient the reader can swap (honey, juice, zest, vanilla, herbs, ginger, tea, apricots,
cherries: anything whose row offers a substitute), write a token instead of the word: `{<row id>:<form>}`. Russian forms are cases `nom`, `gen`, `acc`, `ins`; English forms are `one`, `other`.
The token shows the chosen substitute in that form:

```json
"prep": {
  "ru": "Очистите и нарежьте хрен, смешайте с водкой, {honey:ins} и {lemon-juice:ins}.",
  "en": "Peel and slice horseradish; combine with vodka, {honey:one} and {lemon-juice:one}."
}
```

→ «…смешайте с водкой, мёдом и лимонным соком», or «…сиропом агавы и лимонным соком» when agave syrup is
chosen. The token's id must be one of the recipe's rows. A token or clause that starts a sentence is
capitalized.

When the step itself does not fit the substitute ("split the vanilla" with vanilla extract, "remove the zest"
with dried peel), wrap the clause: `{<row id>|clause as written}`. With the row's own ingredient the clause shows
as written; with a substitute it is replaced by that substitute's `prep` clause from the catalogue (`alts[].prep`,
both languages, lower case, no final period), so write the clause so either reading fits the sentence:

```json
"ru": "Грубо раздробите кофе, {vanilla-pod|разрежьте ваниль}, залейте водкой.",
"en": "Coarsely crack coffee beans, {vanilla-pod|split vanilla}, cover with vodka."
```

→ «…кофе, добавьте ванильный экстракт, залейте водкой» when vanilla extract is chosen. Sugar's substitutes
(cane, brown, beet) are kinds of sugar, so "сахар" / "sugar" may stay a plain word. `test_recipes_text.mjs`
fails when a swappable ingredient is named outside a token or clause, when a clause's row has a substitute
without a `prep` clause, or when a substitute's prep still names the replaced ingredient.

### New ingredients

Every row id must exist in `site/ingredients.json`. Reuse an existing id whenever the ingredient is the same,
whatever the wording in the recipe (`{q} кориандра` on `coriander-seed`). For a genuinely new ingredient add an
entry keyed by a stable lowercase kebab-case English id, following the existing entries:

- `name`: `en.one`/`en.other`; `ru.nom`/`gen`/`acc`/`ins`, plus `ru.one`/`few`/`many` (the phrase after
  1 / 2 / 5) for anything counted in pieces.
- `kind`: `liquid`, `dissolves` (sugar, honey, syrups) or `solid`. `measure`: `weight`, `volume`, `count` or
  `taste`. `us`: how US units show it (`weight`, `weight+cups`, `cups`, `spoons`, `count`).
- Numbers for the jar and the units: `mlPerG` (solids and dissolving ingredients), `gPerCup`, `gPerTsp`,
  `gPerPiece` (counted things), `countStep` (rounding step for counted things, e.g. `0.25` for zest per fruit),
  with `source` (use `"estimate"` when unsourced). See `docs/ingredient-data.md`.
- `bitter`: required, `false` or a hint (see "Bitterness").
- `vegan` (`true` unless an animal product), `forms` for berries that also come frozen (`fresh` with
  `"default": true`, and `frozen`), and `alts` for substitutes (`to`, `factor`, optional `unit`, `note` in both
  languages, and `prep` in both languages: the clause that replaces the recipes' `{id|…}` preparation clauses
  for that substitute, e.g. "add the vanilla extract").
- `emoji` and `svg`: start with `"svg": false` and add the icon as described next.

`node --test scripts/test_ingredients.mjs` checks the entry.

### Ingredient icons

The ingredient registry, `site/ingredients.json`, is the authoritative source of ingredient IDs. Reuse an
existing ID for the same ingredient in either language, including vegan substitutions; do not create separate
icons for translations or different quantities. Do not guess IDs from display text or create a replacement
registry.

When a recipe introduces a genuinely new ingredient:

1. Add the ingredient to the registry as described in "New ingredients", with an appropriate emoji fallback
   and initially `"svg": false`.
2. Draw an original icon as native SVG markup in `site/icons/ingredients/<id>.svg`. Use the existing icons as
   style references. Do not copy, trace or embed third-party icons, emoji artwork, photos or generated raster
   images. Generated concept art may be used for visual inspiration only.
3. Use `xmlns="http://www.w3.org/2000/svg"` and `viewBox="0 0 24 24"`, no root width or height,
   a 1 px minimum clear margin, and a roughly 18×18 main silhouette. Use outline `#252822`, stroke width
   1.5, round caps and joins, at most three muted natural fill colors plus the outline, and no gradients,
   shadows, filters, text or external references. Keep coordinates to one decimal place and aim for under
   1.5 KB per file. Allowed elements: svg, g, path, circle, ellipse, rect, line, polyline, polygon, title.
   Include an English title; the ingredient row supplies the accessible name, so its image uses empty alt text.
4. Distinguish similar ingredients by silhouette and details, not color alone: citrus zest is a curled peel,
   juice a drop or glass, dried fruit a darker wrinkled form; peppercorn has a wrinkle, allspice a larger brown
   sphere, juniper a three-point tip, blackcurrant a dried flower tip, blueberry a five-point crown.
5. Once the file exists and passes validation, set `"svg": true` in the registry. Preserve the emoji fallback
   for entries without SVGs. Ensure the renderer uses the local SVG path and the PWA precaches it.
6. Verify XML, allowed elements, absence of scripts/event handlers/external references, matching registry IDs
   and files, and the required viewBox. Run `python scripts/test_icons.py` when the icon validation test exists
   (otherwise add it and wire it into CI with the catalogue test as part of the icon implementation).
   Check the actual icons at 16, 20 and 48 px on `#f4efe7` using an HTML contact sheet in git-ignored
   `.image-work/`; inspect ingredient rows at 320 and 1280 px. Confirm the PWA test server serves SVG as
   `image/svg+xml` and test offline loading. Run the catalogue tests as well.

Commit new ingredients, their SVGs and registry flags together. Do not mark an icon complete just because a
PNG concept sheet exists. Report any skipped icons or unrun checks.

### Places that hard-code the recipe count

Currently 45 recipes in total: 44 infusions and 1 cold drink. When a count changes, update all of these:

- `scripts/test_catalogue.py`: `len(RECIPES) == 40`, the id range, the slug count and the `expected`
  temperature-group counts in `test_temperature_groups`
- `scripts/test_recipes_text.mjs`: the expected lists in `vegan status` (the count of vegan recipes) and
  `frozen-capable recipes`
- `site/index.html`: the meta description and the footer fallback (`INFUSION LAB / 40 recipes`, shown only
  until the app loads)
- `README.md`: the total in the first paragraph

The page itself counts recipes from `recipes.json` (headline, footer, temperature groups), so `site/app.js` needs no edit.

## 3. Find photos

### Licensing policy

The site is public, so use **openly licensed images only**: Creative Commons (any variant, including NC/ND,
because the site is personal and non-commercial), CC0 and public domain. Never copy images from shops, blogs or
image search results without such a license. Every stored image keeps its author, license and source link,
and the gallery shows them. Re-encoding and resizing is the only change made to any image, so ND images are fine.

Sources: Openverse (mostly Flickr) and Wikimedia Commons, both searched by `tools/images/images.py`.

The owner has authorized agents to select and store suitable openly licensed photos without separate per-photo approval. Keep attribution and source links, screen the photos for relevance, and use the optional owner review only when requested or when a candidate is ambiguous.

### Aim for each recipe

3–5 images that mix these kinds:

- `drink`: the finished infusion or liqueur (a jar, a bottle or a glass; a commercial bottle of the same style
  is fine)
- `ingredient`: the main fruit, spice or herb
- `serving`: a cocktail, glass, or food pairing

The first image is the cover used on the catalogue card. Prefer a drink photo there when a good one exists.

### Tooling

Requires Python 3.10+ and Pillow (`pip install Pillow`). Working files go in `.image-work/` (git-ignored).
Only `store` writes into `site/`.

```sh
# 1. Search. Queries come from tools/images/queries.json; add an entry for the new slug first
#    (format: [kind, query]). Without an entry the tool builds queries from the names and photoQuery.
python tools/images/images.py search sea-buckthorn
#    Ad-hoc extra queries (results are appended to earlier candidates):
python tools/images/images.py search sea-buckthorn --query "drink:облепиховая настойка" --query "serving:sea buckthorn tea"

# 2. Screen. Builds .image-work/sheets/<slug>.jpg: a grid where every tile is labelled with
#    its index and kind (D/I/S). Open the image and look at every tile.
python tools/images/images.py sheets sea-buckthorn

# 3. Shortlist by index, cover first.
python tools/images/images.py pick sea-buckthorn 4 0 7 12 3

# 4. Optional owner review, only if requested. Builds a page with your shortlist plus the other candidates.
python tools/images/images.py review sea-buckthorn
python -m http.server 8765 --bind 127.0.0.1 --directory .image-work/review
#    The owner clicks to reject or add, picks a cover, then presses "Copy decisions".
#    Save the copied JSON to a file and apply it:
python tools/images/images.py decide decisions.json

# 5. Repeat 1–4 for any recipe left with fewer than 3 images. Then store:
python tools/images/images.py store sea-buckthorn
```

`store` downloads each pick, re-encodes it (which strips EXIF and anything that is not pixel data), writes
`site/photos/<slug>/<n>.jpg` and `<n>-s.jpg`, and updates that slug's entry in `site/photos.json`:

```json
"sea-buckthorn": [
 {"file": "./photos/sea-buckthorn/1.jpg", "thumb": "./photos/sea-buckthorn/1-s.jpg", "w": 1200, "h": 800,
  "kind": "drink", "artist": "Jane Doe", "license": "CC BY-SA 2.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
  "source": "https://www.flickr.com/photos/…"}
]
```

### Search tips

- Search both the Russian and English names. Russian queries return little on Openverse, so add Commons
  queries for the drink's own name (`Khrenovukha`, `Kedrovka`, `Nalewka`, `Wiśniówka`) and for
  Latin plant names (`Hippophae rhamnoides fruit`).
- A comparable commercial liqueur often has good bottle photos (for example `Chambord liqueur`,
  `Mandarine Napoléon`, `Crème de cassis`).
- Watch for homonyms: "mandarin" also returns ducks, "Malibu" returns cars, "Chambord" returns the castle.
  Make queries specific (`mandarin oranges`, `Malibu liqueur bottle`).
- Wikimedia rate-limits fast downloads (HTTP 429). The tool backs off and prefers cached 1280/960 px
  thumbnails, so a large `store` run can still take a few minutes.

## 4. Verify

Run the tests that cover what you changed (the full set is small):

```sh
python scripts/test_catalogue.py
node --test scripts/test_recipes_text.mjs scripts/test_ingredients.mjs scripts/test_text.mjs scripts/test_bitter.mjs
node --input-type=module --check < site/app.js
```

`test_catalogue.py` also checks the photo manifest: every recipe has 3–6 photos, each entry has an
attribution and a Creative Commons license URL, and `site/photos/` holds exactly the files listed.
`test_recipes_text.mjs` checks the rows (ids, one base row, row `alts`), the vegan status, that `prep`
tokens resolve with every vegan substitute, and that every single substitute's prep no longer names the
ingredient it replaces.

To read the rows as the page will show them for the 500 ml recipe, in both languages:

```sh
node --input-type=module -e '
import { readFileSync } from "node:fs";
import { resolveRow } from "./site/subs.mjs";
import { rowLabel } from "./site/text.mjs";
const cat = JSON.parse(readFileSync("site/ingredients.json", "utf8"));
const r = JSON.parse(readFileSync("site/recipes.json", "utf8")).find(r => r.slug === process.argv[1]);
for (const lang of ["ru", "en"]) for (const row of r.ingredients)
  console.log(rowLabel(resolveRow(row, cat, {}), row, cat, {lang, system: "metric"}));
' sea-buckthorn
```

Preview locally and open the new recipe in both languages (`?recipe=<slug>&lang=ru`, `&lang=en`). Check the
gallery arrows and thumbnails, the credits, the ingredient rows in a small and a large jar and in every unit
system, the substitutes and the vegan badge:

```sh
python -m http.server 8000 --directory site
```

On Windows, Python can serve `.js` files as `text/plain` (taken from the registry), and the page then sticks on
"Loading recipes…". Use this instead:

```sh
python -c "import mimetypes,runpy,sys;mimetypes.add_type('text/javascript','.js');mimetypes.add_type('text/javascript','.mjs');sys.argv=['http.server','8000','--directory','site'];runpy.run_module('http.server',run_name='__main__')"
```

## Cold, alcohol-free recipes
For cold drinks, append an object with `type: "cold"`, `vegan: true` for inherently vegan recipes (a test checks it against the status derived from the rows), `servings: 2`, `minutes`, and localized `tips` in addition to `id`, `slug`, `name`, `icon`, `color`, `ingredients`, `prep`, and `photoQuery`. Omit `temp`, `hours` and `regular`; do not add a liquor ingredient. Ingredients are rows like an infusion's, without a `"role": "base"` row. Cold drinks are excluded from temperature tables and infusion-specific tests. The serving selector scales explicit amounts from 1–4 servings. Update total counts, not infusion-only counts. Use the same openly licensed photo selection and attribution process, with no separate owner approval required. An original cold-drink illustration is permitted while the gallery is being sourced. When a photo illustrates the style rather than the exact vegan recipe, label it as a serving example.

## Dishes (regular food recipes)
Food recipes are `type: "dish"`. They show under **Food** in the catalogue's Drinks/Food switch (the switch appears once the first dish exists), get the servings layout of cold drinks, and never appear in temperature tables. `scripts/test_catalogue.py` (`check_dish`) validates them.

Fields: `id`, `slug`, `type: "dish"`, `name`, `icon`, `color`, `servings` (the recipe's own yield; the selector offers 1–4 and up to twice that), `prepMinutes` and `cookMinutes` (or one `minutes`), `ingredients`, `steps` (`{ru: [...], en: [...]}`, same length; or a single `prep` paragraph), optional `tips`, `tags` (`[{ru, en}]`, the first one is the card chip), `links`, `source` and `photoQuery`. Omit `temp`, `hours` and `regular`.

Ingredient rows may use a catalogue `id` (full features: unit switching, substitutes, vegan badge), or skip it for anything the catalogue does not know, which is most of an imported dish:

- `{"qty": 30, "unit": "g", "text": {"ru": "{q} сливочного масла", "en": "{q} butter"}}`: weighed and measured rows (`g`, `ml`, `tsp`, `tbsp`, `pinch`) still switch units.
- `{"qty": 2, "unit": "cup", "text": {...}}`: cups stay cups in every unit system. Prefer grams when the weight is known.
- `{"qty": 4, "unit": "pc", "text": {"ru": "{n} {pl:зубчик|зубчика|зубчиков} чеснока", "en": "{n} garlic {pl:clove|cloves}"}}`: counted rows use `{n}` and `{pl:...}`.
- `{"text": {"ru": "соль по вкусу", "en": "salt to taste"}}`: no `qty`, shown as written and never scaled.

A dish with an id-less row gets no vegan badge, since its rows can't be checked.

Every dish is bilingual like the rest of the site: translate an imported recipe into the other language, and write metric amounts where the source uses cups for something with a known weight.

## Saved links and sources (any recipe)
`links` is a list of `{"url": "https://…", "title": {"ru", "en"} or "text", "kind"?}`. The page shows each as a "Watch on Instagram / YouTube / TikTok" or "Open link" card in a **Videos & links** panel; `kind` is optional and is worked out from the host. Only `https` links are shown, and posts are linked rather than embedded (Instagram and TikTok embeds load third-party trackers and fail offline). `source` is `{"name": {"ru", "en"}, "url"?: "https://…"}` and credits where the recipe came from (a ReciMe import, a site, a person).

## Importing from ReciMe
ReciMe has no public API or bulk export (as of December 2026). Per recipe it offers a share link and a PDF export; a Chrome extension prints whole cookbooks to a page you save as PDF. Import from those PDFs or share links: transcribe the recipe as a dish, translate it, keep ReciMe's original video link (Instagram, TikTok, YouTube) in `links`, and set `source` to ReciMe. Don't scrape ReciMe's private API.
