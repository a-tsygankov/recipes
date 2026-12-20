#!/usr/bin/env python3
"""Regression check for accidentally nesting component styles in media queries."""
import pathlib, re, unittest
SITE=pathlib.Path(__file__).resolve().parents[1]/"site"
class StyleTests(unittest.TestCase):
    def test_component_rules_are_global(self):
        css=re.sub(r"/\*.*?\*/","", (SITE/"style.css").read_text(encoding="utf-8"), flags=re.S)
        # Remove quoted strings before checking structural braces.
        css=re.sub(r'''(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')''',"",css)
        depth=0
        top=[]
        for token in re.split(r"([{}])",css):
            if token=="{":
                depth+=1
            elif token=="}":
                depth-=1
                self.assertGreaterEqual(depth,0)
            elif depth==0:
                top.append(token.strip())
        self.assertEqual(depth,0)
        for selector in (".ingredients-heading",".recipe-page .calculator",".panel .ingredient-check",
                         ".headspace-row",".headspace-marks",".ingredient-icon",".jar-dialog",".units",
                         ".row-controls",".alt-select",".segmented",".segmented button[aria-checked=true]",
                         ".alt-note",".vegan-status",".comments",".comment-stars button",".comment-hp",
                         ".photo-dialog",".admin-dialog",".brandmark","html.admin-mode .brand::after",".update-banner",".update-banner[hidden]"):
            self.assertIn(selector,top)
    def test_markup_and_accessibility(self):
        app=(SITE/"app.js").read_text(encoding="utf-8")
        html=(SITE/"index.html").read_text(encoding="utf-8")
        for marker in ('class="ingredients-heading"','class="recipe-safety"','class="calculator-help"',
                       'class="headspace-row"','id="headspace"','id="jar"','id="custom-ml"',
                       'class="ingredient-icon"','aria-hidden="true"','<dialog',
                       'class="alt-select" data-alt="','class="segmented" role="radiogroup"','role="radio"',
                       'class="alt-note"','id="vegan-badge"','id="vegan-hint"'):
            self.assertIn(marker,app)
        for marker in ('id="units-metric"','id="units-us"','id="units-cups"'):
            self.assertIn(marker,html)
        for gone in ("volume-presets","vegan-toggle","vegan-track","liquor-volume","veganMode",
                     "proportions.mjs","vegan.mjs"):
            self.assertNotIn(gone,app)
        # Comments: visitor text goes through textContent only (global constraint).
        comments=(SITE/"comments.mjs").read_text(encoding="utf-8")
        self.assertNotIn("innerHTML",comments)
        for marker in ('"aria-live": "polite"','"aria-pressed"','accept: "image/*"','tabindex: "-1"','h("dialog"'):
            self.assertIn(marker,comments)
        self.assertFalse((SITE/"proportions.mjs").exists())
        self.assertFalse((SITE/"vegan.mjs").exists())
    def test_bilingual_labels_reflow(self):
        css=(SITE/"style.css").read_text(encoding="utf-8")
        app=(SITE/"app.js").read_text(encoding="utf-8")
        self.assertIn("word-break:normal;overflow-wrap:normal;hyphens:none",css)
        self.assertIn('unitsMetric:"г/мл",unitsUs:"US",unitsCups:"чашки"',app)
        self.assertIn('unitsMetric:"g/ml",unitsUs:"US",unitsCups:"cups"',app)
        self.assertIn('asWritten:"Как в рецепте (500 мл {b})"',app)
        self.assertIn('asWritten:"As written (500 ml {b})"',app)
        self.assertIn('formFresh:"свежие",formFrozen:"замороженные"',app)
        self.assertIn('formFresh:"fresh",formFrozen:"frozen"',app)
        self.assertIn('vegan:"Веганский",canBeVegan:"Можно веганским"',app)
        self.assertIn('vegan:"Vegan",canBeVegan:"Can be vegan"',app)
if __name__=="__main__":
    unittest.main()
