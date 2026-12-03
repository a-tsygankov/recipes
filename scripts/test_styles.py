#!/usr/bin/env python3
"""Regression check for accidentally nesting component styles in media queries."""
import pathlib, re, unittest
SITE=pathlib.Path(__file__).resolve().parents[1]/"site"
class StyleTests(unittest.TestCase):
    def test_component_rules_are_global(self):
        css=re.sub(r"/\*.*?\*/","", (SITE/"style.css").read_text(), flags=re.S)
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
        for selector in (".panel .vegan-control",".vegan-track",".vegan-guidance",
                         ".ingredients-heading",".recipe-page .calculator",".panel .ingredient-check"):
            self.assertIn(selector,top)
    def test_markup_and_accessibility(self):
        app=(SITE/"app.js").read_text()
        for marker in ('class="ingredients-heading"','role="switch"','class="vegan-track"',
                       'aria-describedby="vegan-status"','class="recipe-safety"','class="calculator-help"'):
            self.assertIn(marker,app)
        self.assertNotIn("volume-presets",app)
if __name__=="__main__":
    unittest.main()
