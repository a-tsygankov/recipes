# Infusion Lab / Лаборатория настоек

Bilingual static website containing 30 infusion recipes from the original conversation plus blueberry and blackberry infusions and a vegan strawberry milkshake (33 total). No npm packages, server or API keys are needed for browsing.

- Catalogue: `?lang=ru` / `?lang=en`; search both languages and ingredients.
- Recipe: `?recipe=mandarin&lang=en` (stable, shareable links).
- Temperature overview: `?view=temperatures&lang=en`.
- Exact-temperature matching on each recipe page; expandable tables with individual durations.
- Each recipe page has a photo gallery (3–5 openly licensed photos of the drink, its ingredients or serving ideas, from Openverse/Flickr and Wikimedia Commons) with author, license and source credited under every image. Photos are stored in `site/photos/` and listed in `site/photos.json`; an original illustration is the fallback.

## Local preview
```sh
python3 -m http.server 8000 --directory site
```
Open http://localhost:8000.

## Adding recipes and photos
See [docs/adding-recipes.md](docs/adding-recipes.md): recipe research and data rules (RU/EN), and the photo search, review and store workflow (`tools/images/images.py`).

## Publishing
Target: https://a-tsygankov.github.io/recipes/

Select **Settings → Pages → Build and deployment → Source: GitHub Actions** once, then use the Pages workflow. GitHub's built-in workflow token cannot enable Pages on a new repository; this setting requires an authorized administrator. The workflow publishes on pushes to main and manual runs.

## Recipe provenance / safety
The 30 recipes and suggested times were transcribed and translated from our conversation. Times are experimental extraction estimates, not validated pasteurization or safety schedules. No claim is made that a particular vessel or sous vide appliance is approved for heating alcohol. The website includes a prominent safety note and traditional alternatives. Brands mentioned are style references only.

## Proportion calculator
Each recipe has a labelled seven-position liquor volume slider (250 ml, 500 ml, 750 ml, 1 L, 1.25 L, 1.5 L, 1.75 L; ticks are labelled compactly in litres; default 500 ml; no duplicate preset buttons). Unsupported legacy URL volumes snap to the nearest available size. All explicit ingredient amounts scale in both languages; ABV, unmeasured seasonings and infusion times remain unchanged. The `ml` query parameter preserves a non-default volume in shared links, and compatible recipe links carry it forward. Run `node --test scripts/test_proportions.mjs` to validate scaling.

## Vegan mode
Each recipe has an opt-in Vegan switch in the ingredients panel. Honey-containing recipes (horseradish, honey chili, ginger lemon, raspberry) provide selectable agave, maple or verified vegan sugar alternatives. Other recipes keep plant ingredients intact and provide verified vegan liquor and sugar choices, plus a produce coating and additive reminder. Sugar and maple syrup may involve non-vegan processing aids; verify with the producer. Sources: [Vegan Action sugar](https://vegan.org/vegan-faq/do-you-accept-products-that-contain-refined-sugar) and [clarification](https://vegan.org/vegan-faq/clarifying-agents). Substitution amounts are culinary starting estimates, not exact sweetness equivalences. The slider scales chosen alternatives. Vegan mode and per-recipe options persist in the URL (`vegan=1&vopts=2:maple`); mode carries across compatible recipes, while ingredient-specific choices do not. Tests: `node --test scripts/test_vegan.mjs`.

## Responsive recipe UI
The Vegan switch lives alongside the Ingredients heading with a 44px minimum touch target; alternatives, safety details and calculator explanations use progressive disclosure. The recipe shows preparation, a choice of infusion method, and finishing separately. Pages builds version CSS/JS/data URLs to avoid mixed cached releases. A separate, non-blocking CI job checks Chromium and WebKit at 320, 390, 430, 768 and 1280px, exercises switching, scaling and language changes, and uploads mobile screenshots. The publishing build separately checks CSS brace balance, global switch styles and accessible markup before deploying.

Bilingual labels use normal word wrapping with no automatic hyphenation. At widths up to 480px, the Vegan mode control occupies a full row below the Ingredients heading, preventing competition for space. Browser regression tests check individual word rectangles in both languages and both switch states; the main build also checks the relevant CSS and strings.

## Cold drinks
Alcohol-free recipes share catalogue search and language switching, but have a serving calculator rather than a liquor-volume slider. They are excluded from sous vide temperature groups. The strawberry milkshake uses an original illustration until suitable openly licensed photos are stored. Recipe research: [Minimalist Baker](https://minimalistbaker.com/creamy-vegan-strawberry-milkshake/), [Aninas Recipes](https://www.aninas-recipes.com/recipes/vegan-strawberry-milkshake/), [INMYROOM Food](https://food.inmyroom.ru/recipes/22086-veganskij-molochnyj-koktejl-s-klubnikoj). The quantities are from the conversation, not copied from these sources.
