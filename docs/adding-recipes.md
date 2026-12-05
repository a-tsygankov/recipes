# Adding a recipe and its photos

This guide is for any agent (or person) extending Infusion Lab. It covers researching a recipe, writing it in
Russian and English, finding openly licensed photos, checking their relevance and attribution, and publishing.

The site is static and has no build step. Everything a recipe needs lives in four places:

| File | What it holds |
|---|---|
| `site/recipes.json` | Recipe data in both languages (source of truth) |
| `site/photos.json` | Photo gallery per recipe: files, kind, author, license, source |
| `site/photos/<slug>/` | Stored images: `<n>.jpg` (≤1200 px) and `<n>-s.jpg` (≤480 px) |
| `site/vegan.mjs` | Honey substitution amounts (only when the recipe uses honey) |

Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`, which runs the tests first.
Commit and push only when the owner asks.

## 1. Research the recipe

1. Search in both languages and compare at least two or three sources. Good queries:
   - RU: `настойка на <ингредиент> рецепт`, `<название>ка домашняя`, `наливка из <ингредиент>`
   - EN: `<ingredient> infused vodka recipe`, `<ingredient> liqueur recipe`, `homemade <ingredient> liqueur`
2. Normalise to the house base: **500 ml of 40% vodka**. Scale every other amount to match and use metric units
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
 "id": 34,
 "slug": "sea-buckthorn",
 "name": {"ru": "Облепиховая", "en": "Sea buckthorn"},
 "icon": "🟠",
 "color": "#e8902a",
 "temp": 55,
 "hours": [3, 4],
 "regular": {"ru": "10–14 дней", "en": "10–14 days"},
 "ingredients": {
  "ru": ["500 мл водки (40%)", "250 г облепихи", "60–90 г сахара"],
  "en": ["500 ml vodka (40% ABV)", "250 g sea buckthorn berries", "60–90 g sugar"]
 },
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
- `ingredients`: **the same number of lines in the same order** in `ru` and `en`, because vegan choices are
  stored by line index.
  - Line 1 must be the base liquor, exactly `500 мл водки (40%)` / `500 ml vodka (40% ABV)`.
  - The proportion calculator (`site/proportions.mjs`) rescales every number in a line except one followed by `%`.
    Use `–` (en dash) for ranges and `¼ ½ ¾ ⅓ ⅔` for fractions. Write unmeasured items without digits
    (`pinch of salt`, `щепотка соли`).
  - A line containing `sugar`/`сахар` automatically gets vegan sugar alternatives.
  - A line containing `honey`/`мёд` **requires** an entry in `honeyAmounts` in `site/vegan.mjs`, with the
    honey amount for the 500 ml recipe. Also add the slug to the expected list in the test
    `all honey recipes have three plant-based options` in `scripts/test_vegan.mjs`.
    Then check the Russian preparation text in vegan mode, where `мёд/мёда/мёдом` is replaced by
    `выбранный подсластитель`/`выбранным подсластителем`, and make sure it still reads correctly.
- `prep`: preparation steps, without the shared cold, sous vide and finishing steps (the page adds those).
- `photoQuery`: a short English phrase for the main ingredient. The image tool uses it as a fallback search.
- `frozen` (optional, only `true`): set it for berry and cherry recipes that work with frozen fruit. The page then
  shows a shared "Frozen berries" step (`frozenStep` in `site/app.js`): weigh frozen, skip crushing, add straight
  from the freezer with the juice for the traditional method, thaw in the refrigerator first for sous vide, strain
  without pressing. Don't repeat that advice in `prep`. Add the slug to the expected set in
  `test_frozen_berry_note` in `scripts/test_catalogue.py`.

### Ingredient icons (when the structured ingredient catalogue is available)

The ingredient registry, `site/ingredients.json`, is the authoritative source of ingredient IDs. Reuse an
existing ID for the same ingredient in either language, including vegan substitutions; do not create separate
icons for translations or different quantities. If the registry is missing, stop the icon task and report the
missing prerequisite; do not guess IDs from display text or create a replacement registry.

When a recipe introduces a genuinely new ingredient and the registry exists:

1. Add the ingredient to the registry using its existing schema, a unique stable lowercase kebab-case ID,
   localized names where required, an appropriate emoji fallback, and initially `"svg": false`.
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

Currently 33 recipes in total: 32 infusions and 1 cold drink. When a count changes, update all of these:

- `scripts/test_catalogue.py`: `len(RECIPES) == 33`, the id range, the slug count and the `expected`
  temperature-group counts in `test_temperature_groups`
- `scripts/test_proportions.mjs` and `scripts/test_vegan.mjs`: `assert.equal(recipes.length,32)` (infusions only)
  and the test names
- `site/app.js`: the `eyebrow` strings (`ДОМАШНИЕ НАПИТКИ / 33 РЕЦЕПТА`, `HOMEMADE DRINKS / 33 RECIPES`).
  Russian needs the right noun form: 21/31 рецепт, 22–24/32–34 рецепта, 25–30/35+ рецептов.
- `site/index.html`: the meta description and the footer (`INFUSION LAB / 33 recipes`)
- `README.md`: the total in the first paragraph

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
node --test scripts/test_proportions.mjs scripts/test_vegan.mjs
node --input-type=module --check < site/app.js
```

`test_catalogue.py` also checks the photo manifest: every recipe has 3–6 photos, each entry has an
attribution and a Creative Commons license URL, and `site/photos/` holds exactly the files listed.

Preview locally and open the new recipe in both languages (`?recipe=<slug>&lang=ru`, `&lang=en`). Check the
gallery arrows and thumbnails, the credits, the calculator at 250 ml and 1.75 L, and vegan mode:

```sh
python -m http.server 8000 --directory site
```

On Windows, Python can serve `.js` files as `text/plain` (taken from the registry), and the page then sticks on
"Loading recipes…". Use this instead:

```sh
python -c "import mimetypes,runpy,sys;mimetypes.add_type('text/javascript','.js');mimetypes.add_type('text/javascript','.mjs');sys.argv=['http.server','8000','--directory','site'];runpy.run_module('http.server',run_name='__main__')"
```

## Cold, alcohol-free recipes
For cold drinks, append an object with `type: "cold"`, `vegan: true` for inherently vegan recipes, `servings: 2`, `minutes`, and localized `tips` in addition to `id`, `slug`, `name`, `icon`, `color`, `ingredients`, `prep`, and `photoQuery`. Omit `temp`, `hours` and `regular`; do not add a liquor ingredient. Keep ingredient lines aligned. Cold drinks are excluded from temperature tables and infusion-specific tests. The serving selector scales explicit amounts from 1–4 servings. Update total counts, not infusion-only counts. Use the same openly licensed photo selection and attribution process, with no separate owner approval required. An original cold-drink illustration is permitted while the gallery is being sourced. When a photo illustrates the style rather than the exact vegan recipe, label it as a serving example.
