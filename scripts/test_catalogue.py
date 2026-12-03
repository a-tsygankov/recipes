#!/usr/bin/env python3
import json
import pathlib
import unittest

SITE = pathlib.Path(__file__).resolve().parents[1] / "site"
RECIPES = json.loads((SITE / "recipes.json").read_text())

class CatalogueTests(unittest.TestCase):
    def test_all_recipes(self):
        self.assertEqual(len(RECIPES), 30)
        self.assertEqual([r["id"] for r in RECIPES], list(range(1, 31)))
        self.assertEqual(len({r["slug"] for r in RECIPES}), 30)

    def test_languages_and_fields(self):
        for r in RECIPES:
            with self.subTest(recipe=r["slug"]):
                self.assertRegex(r["slug"], r"^[a-z0-9-]+$")
                self.assertRegex(r["color"], r"^#[0-9a-fA-F]{6}$")
                self.assertTrue(r["icon"] and r["photoQuery"])
                for l in ("ru", "en"):
                    for field in ("name", "prep", "regular"):
                        self.assertTrue(r[field][l])
                    self.assertGreaterEqual(len(r["ingredients"][l]), 2)
                self.assertIn(r["temp"], (45, 50, 55, 57, 60))
                self.assertEqual(len(r["hours"]), 2)
                self.assertGreater(r["hours"][0], 0)
                self.assertGreaterEqual(r["hours"][1], r["hours"][0])

    def test_temperature_groups(self):
        expected = {45: 3, 50: 10, 55: 14, 57: 2, 60: 1}
        actual = {t: sum(r["temp"] == t for r in RECIPES) for t in expected}
        self.assertEqual(actual, expected)

    def test_assets(self):
        for name in ("index.html", "style.css", "app.js", "photos.json"):
            self.assertTrue((SITE / name).is_file())
        manifest = json.loads((SITE / "photos.json").read_text())
        for slug, item in manifest.items():
            self.assertIn(slug, {r["slug"] for r in RECIPES})
            self.assertTrue((SITE / item["file"]).is_file())
            for k in ("artist", "license", "licenseUrl", "source"):
                self.assertTrue(item[k])

if __name__ == "__main__":
    unittest.main()
