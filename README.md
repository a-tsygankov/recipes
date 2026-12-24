# Infusion Lab / Лаборатория настоек

Bilingual static website containing 30 infusion recipes from the original conversation plus blueberry and blackberry infusions, seven unsweetened or nearly unsweetened infusions (anise, caraway, walnut membrane, tarragon, celery-pepper, thyme, dry lemon) ten gin infusions (sloe, rhubarb, strawberry, Earl Grey, butterfly pea, damson, blood orange, cranberry-orange, elderflower, hibiscus) and a vegan strawberry milkshake (50 total). No npm packages, server or API keys are needed for browsing.

- Catalogue: `?lang=ru` / `?lang=en`; search both languages and ingredients.
- Recipe: `?recipe=mandarin&lang=en` (stable, shareable links).
- A link to a recipe that the visitor's cached (offline) release does not have yet loads the newest release and opens the recipe, instead of saying "Recipe not found".
- Share button next to "All recipes" on each recipe page: opens the system share sheet (phones, Safari, Edge) or copies the link, and shows it to copy by hand if the clipboard is blocked. The link is the current page URL, so it keeps the language and the calculator choices (jar, headspace, units, substitutes, servings).
- Temperature overview: `?view=temperatures&lang=en`.
- Food: regular dishes (`type: "dish"`) appear under a Drinks/Food switch (`?section=food`) once the first one is added; they scale by servings and list numbered steps. Any recipe can carry saved links (Instagram, TikTok, YouTube, web pages) shown as "Watch on …" cards, and a source credit. See [docs/adding-recipes.md](docs/adding-recipes.md#dishes-regular-food-recipes).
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

Select **Settings → Pages → Build and deployment → Source: GitHub Actions** once, then use the Pages workflow. GitHub's built-in workflow token cannot enable Pages on a new repository; this setting requires an authorized administrator. The workflow publishes on pushes to main and manual runs; pull requests to main run the same checks without deploying.

## Recipe provenance / safety
The 30 recipes and suggested times were transcribed and translated from our conversation. Times are experimental extraction estimates, not validated pasteurization or safety schedules. No claim is made that a particular vessel or sous vide appliance is approved for heating alcohol. The website includes a prominent safety note and traditional alternatives. Brands mentioned are style references only.

## Jar calculator
Each infusion page scales the recipe to a jar instead of a fixed volume. The jar select offers "As written (500 ml vodka)", Ball presets (wide and regular mouth, 8 oz to 1 gal), 0.5 / 1 / 3 L jars and a custom jar (brimful volume in ml or fl oz); the default is the Ball 64 oz wide-mouth jar. A headspace slider (0–30 %, default 5 %) sets the free space under the rim; the mini jar drawing next to it shows the line, its depth below the rim and the volume under it, and opens a larger view with all reference lines. Amounts are sized so the vodka, fruit and sugar fit below the line and the fruit stays under the liquid; ranges count at their upper end. Syrup added after straining counts toward a finished-drink check: the strained drink plus finish rows must fit the jar brimful. The vodka line also suggests a bottle split. Calculation: `site/fill.mjs`, jar geometry: `site/jar.mjs`, presets: `site/jars.json`.

## Units
A header switch next to RU/EN toggles g/ml, US (fl oz for vodka, oz/lb for fruit with "≈ N cups" where useful, cups/tbsp for sugar and syrups with grams in brackets) and cups & spoons (cups via each ingredient's cup weight, which differs for fresh and frozen fruit; vodka in ¼ cups with fl oz). Rows the recipe measures in spoons stay spoon measures (3 tsp and up read as tbsp; outside g/ml, 4 tbsp and up as cups), and spoon-measured spices switch to ounces past 4 tbsp in US mode. 1 US cup = 236.6 ml. Conversions: `site/units.mjs` with the ingredient data in `site/ingredients.json`.

## Substitutes and fresh/frozen
Rows with substitutes have a compact select ("as written" first, then the substitutes, e.g. agave or maple syrup or sugar for honey, bottled juice for fresh lemon juice, vanilla extract for a pod, sweet for sour cherries). A substitute converts its own row (maple syrup is 1.4 × the honey by weight; extract is measured in tablespoons), shows a short note under the row, renames it in the preparation text and recomputes the jar fill. Rows with berries or cherries that also come frozen have a fresh/frozen switch; choosing frozen adds the "Frozen berries" step to the instructions. A row whose text fixes the form (the milkshake's frozen strawberries) has no switch. Substitutes and forms: `site/subs.mjs`; labels and preparation text: `site/text.mjs`.

## Bitterness marker
Ingredients that can turn an infusion bitter (zest, tea, herbs, spices, wood, coffee, stones, cores) carry a drop mark. Hover, tap or keyboard opens a hint with when it happens and how to avoid it; a recipe can word its own timing, and a substitute shows its own hint. Data: `bitter` in `site/ingredients.json` and on recipe rows; logic: `site/bitter.mjs`; rules for new recipes: [docs/adding-recipes.md](docs/adding-recipes.md#bitterness).

## Vegan badge
The Ingredients heading shows "Vegan" when every row is vegan as written, or "Can be vegan" with a hint naming the row to swap (honey) when every non-vegan row has a vegan substitute; after the swap the badge reads "Vegan". The status is derived from the ingredient data, not stored per recipe. Vodka and sugar count as vegan; the calculator help suggests beet sugar to those who avoid bone-char refined sugar.

## Remembered choices
Units, jar and headspace, and per-recipe substitutes and forms (keyed by the row's ingredient id) are kept in `localStorage` under `infusion-prefs` (no cookies, nothing sent anywhere) and mirrored in the URL (`units`, `jar`, `head`, `alt=honey:maple-syrup`, `form=blueberry:frozen`) so a link is shareable. URL parameters win over stored values; unknown values are ignored. Internal links carry only the language. Legacy `ml`, `vegan` and `vopts` links still open the recipe and drop those parameters. Code: `site/prefs.mjs`.

## Responsive recipe UI
The recipe shows preparation, a choice of infusion method, and finishing separately; safety details and calculator explanations use progressive disclosure, and controls keep a 44px minimum touch target. Bilingual labels use normal word wrapping with no automatic hyphenation; row controls sit beside a row when there is room and wrap below it otherwise. Pages builds version CSS/JS/data URLs to avoid mixed cached releases.

## Tests
- Data and markup (Python): `scripts/test_catalogue.py`, `scripts/test_styles.py`, `scripts/test_icons.py`.
- Modules (Node): `node --test scripts/test_jar.mjs scripts/test_units.mjs scripts/test_ingredients.mjs scripts/test_text.mjs scripts/test_recipes_text.mjs scripts/test_fill.mjs scripts/test_prefs.mjs scripts/test_jar_view.mjs scripts/test_comments.mjs scripts/test_dish.mjs scripts/test_owner_media.mjs scripts/test_bitter.mjs`.
- Comments API (Node): `node --test comments-api/test/*.test.mjs`.
- UI (Playwright, CI only; deploy waits for it): `scripts/test_ui.mjs` (also the comments block, against the stub `scripts/fixtures/comments-stub.mjs`) checks Chromium and WebKit at 320, 375, 390, 430, 480, 768 and 1280px (jar select, headspace including a long slider drag, jar dialog, units, 44px header buttons, substitutes, fresh/frozen, vegan badge, remembered choices, legacy links, whole words) and uploads screenshots; `scripts/test_pwa.mjs` checks the versioned Pages build at its project subpath across two deployments, including offline use.

The publishing build runs the Python and Node checks, and the deploy job waits for both them and the UI tests.

## Comments
Visitors can leave a comment, a 1–5 star rating and up to four photos under each recipe, without an account. They are stored by a small Cloudflare Worker (D1 database, R2 bucket for photos) in `comments-api/`; the site side is `site/comments.mjs`. The block appears only when `commentsApi` in `site/config.json` holds the Worker's URL. It ships empty, so the comments are hidden until the Worker is deployed.

- Deploy: the `deploy-api` job in `.github/workflows/pages.yml` runs on a manual run or a push to main that touches `comments-api/`, and only once the owner has set the repository variable `COMMENTS_API_ENABLED=true` after provisioning (until then the job is skipped and main stays green). It needs the GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Set the Worker secrets `ADMIN_TOKEN`, `IP_SALT` and, optionally, `TURNSTILE_SECRET` once with `wrangler secret put`.
- Moderation: the owner deletes a comment with the admin token (see the export guide).

## Own photos and links (admin mode)
In admin mode (triple-tap the header icon and enter `ADMIN_TOKEN`), each recipe page gets a **Your photos and links** panel: add photos straight from the phone (resized to 1600 px with a 480 px thumbnail and EXIF/GPS stripped in the browser, as for comments), add an https link (Instagram, TikTok, YouTube or any page) with an optional title, and delete either. Everyone sees them: own photos lead the gallery (credited "Own photo") and the first one becomes the catalogue card's cover; links join the recipe's **Videos & links** cards. They are stored by the comments Worker (`owner_media` table in D1, files under `owner/` in R2; routes `GET/POST /api/recipes/<slug>/media`, `DELETE /api/media/<id>`, `GET /api/media/covers`), so they need the Worker online and are not part of the offline cache. Recipes themselves still arrive by pull request.
- Moderation: triple-tap the header icon and enter `ADMIN_TOKEN` to turn on admin mode, where any comment can be deleted. Otherwise only a comment's author can delete it.
- Design: [docs/superpowers/specs/2026-12-09-recipe-comments-design.md](docs/superpowers/specs/2026-12-09-recipe-comments-design.md).
- Moving the data to another host: [docs/comments-export.md](docs/comments-export.md).

## Cold drinks
Alcohol-free recipes share catalogue search and language switching, but have a serving calculator (1–4 servings) instead of the jar calculator; substitutes work there too. They are excluded from sous vide temperature groups. The strawberry milkshake uses an original illustration until suitable openly licensed photos are stored. Recipe research: [Minimalist Baker](https://minimalistbaker.com/creamy-vegan-strawberry-milkshake/), [Aninas Recipes](https://www.aninas-recipes.com/recipes/vegan-strawberry-milkshake/), [INMYROOM Food](https://food.inmyroom.ru/recipes/22086-veganskij-molochnyj-koktejl-s-klubnikoj). The quantities are from the conversation, not copied from these sources.
