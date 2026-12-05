# Ingredient icon handoff

## Status

The owner requested that the icon design references be checked into the repository for the agent implementing the ingredient catalogue. The [SVG reference sheet](reference-sheet.html) contains 72 separately authored vector sketches inspired by the five generated visual concept sheets. These are **reference sketches only**, not the original generated PNGs or finalized production assets. Open the HTML file locally in a browser to see the icons, and inspect each article's inline SVG source as needed. Refine or redraw each icon to meet the production brief below. The labels are from the brief and are not an authoritative catalogue.

At the time of this handoff, the main branch did not yet contain `site/ingredients.json`. Do not create production icon files or enable registry flags until the actual structured ingredient data is available. Coordinate with the ingredient implementation agent and use the registry's IDs, not the reference labels, as the source of truth. The reference sheet is intentionally outside `site/`, so it cannot affect the app or its PWA.

The original generated sheets (liquids/sweeteners, citrus/orchard, berries/tropical/produce, roots/nuts/spices, herbs/flavorings/other) could not be transferred as binary PNGs through the repository connection. They are available separately from the owner as a ZIP. The SVG reference sheet is a self-contained alternative that can be used without the original conversation.

## Pickup checklist

1. Pull latest main; read [AGENTS.md](../../AGENTS.md) and [adding-recipes.md](../adding-recipes.md).
2. Finish or coordinate the structured ingredient catalogue and verify the actual IDs.
3. Use the reference sheet and original brief below to draw or refine matching native SVGs. Add missing designs for any extra ingredient IDs.
4. Install only validated icons into `site/icons/ingredients/` and set the corresponding registry flags. Keep the emoji fallback.
5. Verify both languages, vegan substitutions, calculators, small-screen rendering, CI and PWA offline assets. Build a production contact sheet and report test results, skipped IDs and commit/deployment status.
6. Commit and push only as authorized by the owner.

---

## Original owner-supplied icon-agent brief

# Ingredient icons: brief for the icon agent

This brief is for an agent that draws the ingredient icons of Infusion Lab from scratch as SVG files. Until the
icons exist the site shows each ingredient's emoji; every icon you add replaces the emoji for that ingredient.

Read `AGENTS.md` and `docs/adding-recipes.md` first. Commit and push only when the owner asks.

## Prerequisite

The structured ingredient data must exist: `site/ingredients.json`, one entry per ingredient id, each with an
`emoji` and an `svg` flag (see `docs/superpowers/specs/2026-12-04-jar-calculator-design.md`). If that file is
missing, stop and report; do not invent ids.

## What to produce

For every id in `site/ingredients.json`:

1. Draw `site/icons/ingredients/<id>.svg` (the id is the file name, e.g. `blueberry.svg`, `vanilla-pod.svg`).
2. Set `"svg": true` on that entry in `site/ingredients.json`.

Draw every icon yourself as SVG markup. Do not copy, trace or embed existing icon sets, emoji artwork (Apple,
Google, Twemoji, Noto, etc.), clip art or photos, and do not embed raster images. Plain geometric shapes written
by hand are the point: they keep the set consistent and free of licensing questions.

## Style

The icons sit at the start of an ingredient row, at 20–24 px, next to body text on the warm paper background.
They must stay legible at 16 px.

- `viewBox="0 0 24 24"`, no `width`/`height` attributes, `xmlns` set. Keep a 1 px margin inside the box.
- Flat colour, no gradients, no filters, no shadows, no text, no `<style>` blocks, no scripts, no external
  references. Allowed elements: `svg`, `g`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, `polygon`,
  `title`.
- One outline colour for the whole set, `#252822` (the site's `--ink`), stroke width 1.5, round caps and joins.
  Fills use natural colours of the ingredient, slightly muted to sit on `#fffcf7` / `#f4efe7`.
- At most 3 fill colours per icon plus the outline. Simplify: one blueberry with a crown, not a bowl of them;
  a pod, a stick, a leaf.
- Same visual weight across the set: the main shape fills roughly 18×18 of the 24×24 box.
- Readable shapes for look-alikes: separate black peppercorn (small dark sphere with a wrinkle line),
  allspice (larger brown sphere), juniper (blue-black with a three-point star at the tip), blackcurrant (glossy
  black with a dried flower tip), blueberry (blue with a five-point crown). Zest = curled peel strip in the citrus
  colour; juice = a drop or a small glass in the citrus colour; dried versions = the fresh shape with a wrinkled,
  darker fill.
- A `<title>` with the English name, for accessibility when the file is opened alone. The page itself supplies
  the accessible name, so the icon in the row is decorative (`alt=""`).
- Keep each file small (aim for under 1.5 KB); round coordinates to 1 decimal place.

## Where they appear and how they load

`site/app.js` renders `<img class="ingredient-icon" src="icons/ingredients/<id>.svg" alt="" width="20"
height="20">` when `svg` is true and the emoji otherwise. The service worker precaches everything under `site/`
except photos, so the icons work offline after the next release with no extra wiring. If the app does not yet
render SVG icons, adding that branch is part of this task (keep the emoji fallback).

## Expected ids

The authoritative list is `site/ingredients.json`. From the current recipes it will be close to this:

- Liquor and liquids: vodka, water, cognac, lemon-juice, lime-juice, bottled-lemon-juice, coconut-cream,
  plant-creamer
- Sweeteners: sugar, cane-sugar, brown-sugar, caramelized-sugar, beet-sugar, honey, agave-syrup, maple-syrup
- Citrus: mandarin, lemon-zest, lime-zest, orange-zest, grapefruit-zest, grapefruit-pulp, dried-citrus-peel,
  citric-acid
- Fruit and berries: cranberry, cherry, blackcurrant, pineapple, apple, plum, prune, strawberry, raspberry,
  blackberry, blueberry, pear, apricot, dried-apricot, pomegranate, quince, mango, cucumber, coconut-flakes
- Roots and nuts: horseradish, ginger, dried-ginger, pine-nut
- Spices: black-pepper, chili, allspice, clove, cinnamon-stick, star-anise, cardamom, coriander-seed,
  fennel-seed, juniper, vanilla-pod, vanilla-extract, salt
- Herbs and leaves: basil, mint, dill, rosemary, dried-herbs, earl-grey-tea, rose-petals
- Other: coffee-beans, cacao-nibs, oak-chips, xanthan-gum, vegan-ice-cream

## Check your work

1. Validate every file: it parses as XML, the root is `<svg>` with `viewBox="0 0 24 24"`, only the allowed
   elements appear, there are no `href`, `xlink:href`, `<image>`, `<script>`, `<style>`, `on*` attributes or
   external URLs. Add these checks as a test in `scripts/` (for example `scripts/test_icons.py`, run in the CI
   build step next to `test_catalogue.py`) together with: every `svg: true` entry has a file, and every file
   belongs to an id.
2. Build a contact sheet: one HTML page in `.image-work/` (git-ignored) that shows all icons at 16, 20 and
   48 px with their ids, on the site background `#f4efe7`. Look at it in the browser pane at 100 % and fix any
   icon that is unclear at 16 px or looks heavier or lighter than its neighbours.
3. Open a recipe page locally (`preview_start` "site") and check a few rows at 320 px and 1280 px widths.
4. `scripts/test_pwa.mjs` serves files through a small content-type map; add `".svg": "image/svg+xml"` to it so
   the icons are served correctly in that test.
5. Run the tests that cover what you touched (the new icon test, `test_catalogue.py`), then report how many
   icons you drew and which ids, if any, you skipped and why.

Send the owner the contact sheet when you are done so they can review the set in one look.
