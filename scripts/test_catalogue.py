#!/usr/bin/env python3
import json
import pathlib
import unittest

SITE = pathlib.Path(__file__).resolve().parents[1] / "site"
RECIPES = json.loads((SITE / "recipes.json").read_text(encoding="utf-8"))
CATALOGUE = json.loads((SITE / "ingredients.json").read_text(encoding="utf-8"))

INFUSIONS = [r for r in RECIPES if r.get("type") not in ("cold", "dish")]
DISHES = [r for r in RECIPES if r.get("type") == "dish"]
DISH_FIXTURE = json.loads((SITE.parent / "scripts" / "fixtures" / "dish-recipe.json").read_text(encoding="utf-8"))
LINK_KINDS = {"instagram", "youtube", "tiktok", "web"}
COLD = [r for r in RECIPES if r.get("type") == "cold"]

class CatalogueTests(unittest.TestCase):
    def test_all_recipes(self):
        self.assertEqual(len(RECIPES), 50)
        self.assertEqual([r["id"] for r in RECIPES], list(range(1, 51)))
        self.assertEqual(len({r["slug"] for r in RECIPES}), 50)

    def test_languages_and_fields(self):
        for r in INFUSIONS:
            with self.subTest(recipe=r["slug"]):
                self.assertRegex(r["slug"], r"^[a-z0-9-]+$")
                self.assertRegex(r["color"], r"^#[0-9a-fA-F]{6}$")
                self.assertTrue(r["icon"] and r["photoQuery"])
                for l in ("ru", "en"):
                    for field in ("name", "prep", "regular"):
                        self.assertTrue(r[field][l])
                self.assertGreaterEqual(len(r["ingredients"]), 2)
                self.assertIn(r["temp"], (45, 50, 55, 57, 60))
                self.assertEqual(len(r["hours"]), 2)
                self.assertGreater(r["hours"][0], 0)
                self.assertGreaterEqual(r["hours"][1], r["hours"][0])
                self.assertNotIn("frozen", r)

    def test_frozen_berry_note(self):
        # Frozen-capable: a row whose ingredient has a frozen form (the recipe-level flag is gone).
        frozen = {r["slug"] for r in INFUSIONS
                  if any("frozen" in CATALOGUE[row["id"]].get("forms", {}) for row in r["ingredients"])}
        self.assertEqual(frozen, {"cranberry", "cherry", "blackcurrant", "strawberry-basil", "raspberry",
                                  "blueberry-earl-grey", "blueberry", "blackberry", "strawberry-gin", "cranberry-orange-gin"})
        app = (SITE / "app.js").read_text(encoding="utf-8")
        self.assertEqual(app.count('frozenStep:"'), 2)

    def test_temperature_groups(self):
        expected = {45: 7, 50: 17, 55: 21, 57: 3, 60: 1}
        actual = {t: sum(r["temp"] == t for r in INFUSIONS) for t in expected}
        self.assertEqual(actual, expected)

    def test_cold_recipes(self):
        self.assertEqual(len(COLD), 1)
        for r in COLD:
            self.assertTrue(r["vegan"])
            self.assertEqual(r["servings"], 2)
            self.assertGreater(r["minutes"], 0)
            self.assertNotIn("temp", r)
            self.assertNotIn("hours", r)
            self.assertGreaterEqual(len(r["ingredients"]), 2)
            for lang in ("ru", "en"):
                self.assertTrue(r["name"][lang] and r["prep"][lang] and r["tips"][lang])

    def test_assets(self):
        for name in ("index.html", "style.css", "app.js", "photos.json"):
            self.assertTrue((SITE / name).is_file())

    def test_photo_gallery(self):
        manifest = json.loads((SITE / "photos.json").read_text(encoding="utf-8"))
        self.assertTrue({r["slug"] for r in INFUSIONS} <= set(manifest) <= {r["slug"] for r in RECIPES})
        files = {p.relative_to(SITE).as_posix() for p in (SITE / "photos").rglob("*") if p.is_file()}
        used = set()
        for slug, items in manifest.items():
            with self.subTest(recipe=slug):
                self.assertTrue(3 <= len(items) <= 6)
                for item in items:
                    for k in ("file", "thumb"):
                        self.assertTrue(item[k].startswith("./photos/" + slug + "/"))
                        used.add(item[k][2:])
                    self.assertIn(item["kind"], ("drink", "ingredient", "serving"))
                    for k in ("artist", "license", "licenseUrl", "source"):
                        self.assertTrue(item[k])
                    self.assertRegex(item["licenseUrl"], r"^https?://creativecommons\.org/")
                    self.assertRegex(item["source"], r"^https://")
        self.assertEqual(used, files, "photos/ must contain exactly the files listed in photos.json")


    def check_dish(self, r, fixture=False):
        self.assertEqual(r["type"], "dish")
        self.assertRegex(r["slug"], r"^[a-z0-9-]+$")
        self.assertRegex(r["color"], r"^#[0-9a-fA-F]{6}$")
        self.assertTrue(r["icon"])
        self.assertIsInstance(r["servings"], int)
        self.assertGreater(r["servings"], 0)
        self.assertGreater((r.get("prepMinutes") or 0) + (r.get("cookMinutes") or 0) or r.get("minutes", 0), 0)
        self.assertNotIn("temp", r)
        self.assertNotIn("hours", r)
        for lang in ("ru", "en"):
            self.assertTrue(r["name"][lang])
            self.assertTrue(r.get("steps", {}).get(lang) or r.get("prep", {}).get(lang))
        if r.get("steps"):
            self.assertEqual(len(r["steps"]["ru"]), len(r["steps"]["en"]))
        for tag in r.get("tags", []):
            self.assertTrue(tag["ru"] and tag["en"])
        self.assertGreaterEqual(len(r["ingredients"]), 1)
        for row in r["ingredients"]:
            if "id" in row:
                self.assertIn(row["id"], CATALOGUE)
            else:
                # Rows without a catalogue id carry their own text in both languages.
                self.assertTrue(row["text"]["ru"] and row["text"]["en"])
                if "qty" in row:
                    self.assertIn(row["unit"], ("g", "ml", "tsp", "tbsp", "cup", "pc", "pinch"))
        for link in r.get("links", []):
            if not fixture:
                self.assertRegex(link["url"], r"^https://")
            if "kind" in link:
                self.assertIn(link["kind"], LINK_KINDS)
        if r.get("source", {}).get("url"):
            self.assertRegex(r["source"]["url"], r"^https://")

    def test_dishes(self):
        for r in DISHES:
            with self.subTest(recipe=r["slug"]):
                self.check_dish(r)

    def test_dish_fixture(self):
        # The UI test serves this dish alongside the real recipes; it must stay a valid dish.
        self.check_dish(DISH_FIXTURE, fixture=True)
        self.assertNotIn(DISH_FIXTURE["slug"], {r["slug"] for r in RECIPES})

if __name__ == "__main__":
    unittest.main()
