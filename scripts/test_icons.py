#!/usr/bin/env python3
"""Validate the ingredient SVG icons in site/icons/ingredients against the icon brief
(docs/ingredient-icons/README.md) and the registry flags in site/ingredients.json."""
import json
import math
import pathlib
import re
import unittest
import xml.etree.ElementTree as ET

SITE = pathlib.Path(__file__).resolve().parents[1] / "site"
ICONS = SITE / "icons" / "ingredients"
CATALOGUE = json.loads((SITE / "ingredients.json").read_text(encoding="utf-8"))

SVG_NS = "http://www.w3.org/2000/svg"
INK = "#252822"
ALLOWED = {"svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "title"}
SHAPES = ALLOWED - {"svg", "g", "title"}
FORBIDDEN = {"style", "script", "image", "text", "tspan", "use", "defs", "linearGradient", "radialGradient",
             "filter", "pattern", "mask", "clipPath", "foreignObject", "a"}
GEOMETRY_ATTRS = ("x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2")
MAX_BYTES = 1536
LO, HI = 1.0, 23.0
NUMBER = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def local(tag):
    return tag.split("}", 1)[1] if tag.startswith("{") else tag


def one_decimal(token):
    return re.fullmatch(r"[-+]?(?:\d+|\d*\.\d)", token) is not None


class PathScanner:
    """Minimal SVG path-data reader that returns absolute points (including control points)."""

    def __init__(self, d):
        self.d, self.i = d, 0
        self.tokens = []

    def _skip(self):
        while self.i < len(self.d) and self.d[self.i] in " ,\t\r\n":
            self.i += 1

    def _number(self):
        self._skip()
        m = NUMBER.match(self.d, self.i)
        if not m:
            raise ValueError("number expected at %d in %r" % (self.i, self.d))
        self.i = m.end()
        self.tokens.append(m.group())
        return float(m.group())

    def _flag(self):
        self._skip()
        ch = self.d[self.i:self.i + 1]
        if ch not in ("0", "1"):
            raise ValueError("arc flag expected at %d in %r" % (self.i, self.d))
        self.i += 1
        return ch == "1"

    def _more(self):
        self._skip()
        return self.i < len(self.d) and NUMBER.match(self.d, self.i) is not None

    def points(self):
        pts = []
        cx = cy = sx = sy = 0.0
        last_c = last_q = None
        cmd = None
        while True:
            self._skip()
            if self.i >= len(self.d):
                break
            ch = self.d[self.i]
            if ch.isalpha():
                cmd = ch
                self.i += 1
            elif cmd is None:
                raise ValueError("path must start with a command: %r" % self.d)
            elif cmd in "Mm":
                cmd = "L" if cmd == "M" else "l"
            rel = cmd.islower()
            C = cmd.upper()
            ox, oy = (cx, cy) if rel else (0.0, 0.0)
            if C == "Z":
                cx, cy = sx, sy
                last_c = last_q = None
                cmd = None
                continue
            if C in "ML":
                x, y = ox + self._number(), oy + self._number()
                pts.append((x, y))
                cx, cy = x, y
                if C == "M":
                    sx, sy = x, y
                last_c = last_q = None
            elif C == "H":
                cx = ox + self._number()
                pts.append((cx, cy))
                last_c = last_q = None
            elif C == "V":
                cy = oy + self._number()
                pts.append((cx, cy))
                last_c = last_q = None
            elif C in "CS":
                if C == "C":
                    c1 = (ox + self._number(), oy + self._number())
                else:
                    c1 = (2 * cx - last_c[0], 2 * cy - last_c[1]) if last_c else (cx, cy)
                c2 = (ox + self._number(), oy + self._number())
                end = (ox + self._number(), oy + self._number())
                pts += [c1, c2, end]
                last_c, last_q = c2, None
                cx, cy = end
            elif C in "QT":
                if C == "Q":
                    c1 = (ox + self._number(), oy + self._number())
                else:
                    c1 = (2 * cx - last_q[0], 2 * cy - last_q[1]) if last_q else (cx, cy)
                end = (ox + self._number(), oy + self._number())
                pts += [c1, end]
                last_q, last_c = c1, None
                cx, cy = end
            elif C == "A":
                rx, ry, phi = abs(self._number()), abs(self._number()), self._number()
                large, sweep = self._flag(), self._flag()
                end = (ox + self._number(), oy + self._number())
                pts += arc_points((cx, cy), rx, ry, phi, large, sweep, end)
                cx, cy = end
                last_c = last_q = None
            else:
                raise ValueError("unsupported path command %r" % cmd)
        return pts


def arc_points(p0, rx, ry, phi, large, sweep, p1, samples=24):
    """Sample an SVG elliptical arc (endpoint parameterisation, SVG 1.1 F.6.5)."""
    if rx == 0 or ry == 0 or p0 == p1:
        return [p1]
    a = math.radians(phi)
    cos_a, sin_a = math.cos(a), math.sin(a)
    dx, dy = (p0[0] - p1[0]) / 2, (p0[1] - p1[1]) / 2
    x1 = cos_a * dx + sin_a * dy
    y1 = -sin_a * dx + cos_a * dy
    lam = (x1 / rx) ** 2 + (y1 / ry) ** 2
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
    den = rx * rx * y1 * y1 + ry * ry * x1 * x1
    k = math.sqrt(max(0.0, num / den)) * (-1 if large == sweep else 1)
    cxp, cyp = k * rx * y1 / ry, -k * ry * x1 / rx
    ccx = cos_a * cxp - sin_a * cyp + (p0[0] + p1[0]) / 2
    ccy = sin_a * cxp + cos_a * cyp + (p0[1] + p1[1]) / 2

    def ang(ux, uy, vx, vy):
        return math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)

    t1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry)
    dt = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry)
    if not sweep and dt > 0:
        dt -= 2 * math.pi
    elif sweep and dt < 0:
        dt += 2 * math.pi
    out = []
    for i in range(1, samples + 1):
        t = t1 + dt * i / samples
        x, y = rx * math.cos(t), ry * math.sin(t)
        out.append((cos_a * x - sin_a * y + ccx, sin_a * x + cos_a * y + ccy))
    return out


def shape_points(el):
    """Geometry points of a shape; numbers are also returned for the decimal check."""
    tag = local(el.tag)
    num = lambda k: float(el.get(k, "0"))
    tokens = [el.get(k) for k in GEOMETRY_ATTRS if el.get(k) is not None]
    if tag == "circle":
        cx, cy, r = num("cx"), num("cy"), num("r")
        pts = [(cx - r, cy - r), (cx + r, cy + r)]
    elif tag == "ellipse":
        cx, cy, rx, ry = num("cx"), num("cy"), num("rx"), num("ry")
        pts = [(cx - rx, cy - ry), (cx + rx, cy + ry)]
    elif tag == "rect":
        x, y = num("x"), num("y")
        pts = [(x, y), (x + num("width"), y + num("height"))]
    elif tag == "line":
        pts = [(num("x1"), num("y1")), (num("x2"), num("y2"))]
    elif tag in ("polyline", "polygon"):
        nums = NUMBER.findall(el.get("points", ""))
        tokens += nums
        vals = [float(n) for n in nums]
        pts = list(zip(vals[0::2], vals[1::2]))
    elif tag == "path":
        scanner = PathScanner(el.get("d", ""))
        pts = scanner.points()
        tokens += scanner.tokens
    else:
        pts = []
    return pts, tokens


def effective(el, parents, attr):
    node = el
    while node is not None:
        if node.get(attr) is not None:
            return node.get(attr)
        node = parents.get(node)
    return None


class IconTests(unittest.TestCase):
    def test_registry_matches_files(self):
        files = {p.stem for p in ICONS.glob("*.svg")}
        flagged = {i for i, e in CATALOGUE.items() if e.get("svg") is True}
        self.assertEqual(sorted(flagged - files), [], "svg: true without a file")
        self.assertEqual(sorted(files - set(CATALOGUE)), [], "icon files without a catalogue id")
        # A new ingredient may start emoji-only ("svg": false); a file for it must wait until the flag is set.
        self.assertEqual(sorted(files - flagged), [], "icon files whose entry is not svg: true")
        self.assertEqual([p.name for p in ICONS.iterdir() if p.suffix != ".svg"], [])

    def test_each_icon(self):
        files = sorted(ICONS.glob("*.svg"))
        self.assertTrue(files)
        for path in files:
            with self.subTest(icon=path.stem):
                self.check_icon(path)

    def check_icon(self, path):
        raw = path.read_bytes()
        self.assertLess(len(raw), MAX_BYTES, "file size")
        text = raw.decode("utf-8")
        self.assertNotIn("<!doctype", text.lower())
        self.assertNotIn("<!entity", text.lower())
        without_ns = text.replace('xmlns="%s"' % SVG_NS, "", 1)
        self.assertIsNone(re.search(r"url\s*\(|https?:|data:|javascript:|//", without_ns, re.I), "external reference")
        root = ET.fromstring(text)
        self.assertEqual(root.tag, "{%s}svg" % SVG_NS, "root must be <svg> in the SVG namespace")
        self.assertIn('xmlns="%s"' % SVG_NS, text)
        self.assertEqual(root.get("viewBox"), "0 0 24 24")
        self.assertIsNone(root.get("width"))
        self.assertIsNone(root.get("height"))

        parents = {c: p for p in root.iter() for c in p}
        titles = [el for el in root.iter() if local(el.tag) == "title"]
        self.assertEqual(len(titles), 1, "exactly one <title>")
        self.assertIs(parents.get(titles[0]), root)
        self.assertEqual(titles[0].text, CATALOGUE[path.stem]["name"]["en"]["one"])

        fills = set()
        for el in root.iter():
            tag = local(el.tag)
            self.assertTrue(el.tag.startswith("{%s}" % SVG_NS), "foreign element %s" % el.tag)
            self.assertNotIn(tag, FORBIDDEN)
            self.assertIn(tag, ALLOWED, "element <%s>" % tag)
            if tag != "title":
                self.assertFalse((el.text or "").strip(), "text inside <%s>" % tag)
            self.assertFalse((el.tail or "").strip(), "text after <%s>" % tag)
            for name, value in el.attrib.items():
                lname = local(name)
                self.assertFalse(lname.lower().startswith("on"), "event handler %s" % lname)
                self.assertNotEqual(lname, "href")
                self.assertNotIn(lname, ("style", "class", "transform", "filter", "mask", "clip-path"),
                                 "attribute %s (not allowed; coordinates must be checkable as written)" % lname)
            if tag not in SHAPES:
                continue
            stroke = effective(el, parents, "stroke")
            self.assertIn(stroke, (INK, "none"), "stroke colour on <%s>" % tag)
            if stroke == INK:
                self.assertEqual(effective(el, parents, "stroke-width"), "1.5")
                self.assertEqual(effective(el, parents, "stroke-linecap"), "round")
                self.assertEqual(effective(el, parents, "stroke-linejoin"), "round")
            fill = effective(el, parents, "fill")
            self.assertIsNotNone(fill, "<%s> would fall back to the default black fill" % tag)
            self.assertTrue(fill == "none" or re.fullmatch(r"#[0-9a-f]{6}", fill), "fill %r" % fill)
            self.assertFalse(stroke == "none" and fill == "none", "invisible <%s>" % tag)
            if fill not in ("none", INK):
                fills.add(fill)
            for attr in ("opacity", "fill-opacity", "stroke-opacity"):
                self.assertIsNone(el.get(attr), attr)
            pts, tokens = shape_points(el)
            bad = [t for t in tokens if not one_decimal(t)]
            self.assertEqual(bad, [], "coordinates must have at most 1 decimal")
            self.assertTrue(pts, "<%s> without geometry" % tag)
            outside = [(round(x, 2), round(y, 2)) for x, y in pts
                       if not (LO - 1e-6 <= x <= HI + 1e-6 and LO - 1e-6 <= y <= HI + 1e-6)]
            self.assertEqual(outside, [], "<%s> leaves the 1 px margin" % tag)
        self.assertLessEqual(len(fills), 3, "fill colours %s" % sorted(fills))


class PathScannerTests(unittest.TestCase):
    def test_relative_and_smooth_commands(self):
        pts = PathScanner("M2 2l2 1h1v1c1 0 1 1 2 1s1 1 2 1q1 0 1 1t1 1Z").points()
        self.assertEqual(pts[-1], (11.0, 8.0))
        self.assertIn((10.0, 6.0), pts)

    def test_arc_bulge_is_sampled(self):
        pts = PathScanner("M2 12a10 10 0 0 1 20 0").points()
        self.assertAlmostEqual(min(y for _, y in pts), 2.0, places=3)

    def test_compact_arc_flags(self):
        pts = PathScanner("M4 12a8 8 0 1016 0").points()
        self.assertAlmostEqual(pts[-1][0], 20.0)
        self.assertAlmostEqual(max(y for _, y in pts), 20.0, places=3)


if __name__ == "__main__":
    unittest.main()
