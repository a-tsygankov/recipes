#!/usr/bin/env python3
"""Stamp local asset URLs and generate an integrity-checked offline release."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re

scripts = Path(__file__).resolve().parent
site = scripts.parent / "site"
version = os.environ["GITHUB_SHA"][:12]
assert re.fullmatch(r"[a-f0-9]{12}", version)

files = sorted(p for p in site.rglob("*") if p.is_file()
               and p.relative_to(site).parts[0] != "photos"
               and p.name not in {".nojekyll", "sw.js"})
paths = [p.relative_to(site).as_posix() for p in files]
# Any module may import another, so every script is stamped, not a fixed list.
sources = [p for p in files if p.suffix in (".js", ".mjs")] + [site / "index.html", site / "manifest.webmanifest"]
texts = {path: path.read_text(encoding="utf-8") for path in sources}
# Only names written literally as "./name" get ?v=. URLs built at run time (the
# ingredient icons) stay plain, so the worker's precache keys match those requests.
literal = re.compile(r'\./([^"\x27?\s]+)(?:\?v=[a-f0-9]+)?(?=["\x27])')
versioned = ({m.group(1) for text in texts.values() for m in literal.finditer(text)}
             & (set(paths) - {"index.html"}))
pattern = re.compile(r'(\./(?:' + "|".join(map(re.escape, sorted(versioned)))
                     + r'))(?:\?v=[a-f0-9]+)?(?=["\x27])')
for path, text in texts.items():
    path.write_text(pattern.sub(r"\1?v=" + version, text), encoding="utf-8", newline="\n")

assets = {}
for path, name in zip(files, paths):
    digest = base64.b64encode(hashlib.sha256(path.read_bytes()).digest()).decode()
    url = name + ("?v=" + version if name in versioned else "")
    assets[url] = "sha256-" + digest

template = (scripts / "sw.template.js").read_text(encoding="utf-8")
(site / "sw.js").write_text(template.replace("__VERSION__", version)
                            .replace("__ASSETS__", json.dumps(assets, indent=2)),
                            encoding="utf-8", newline="\n")
