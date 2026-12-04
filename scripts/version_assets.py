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
versioned = set(paths) - {"index.html"}
pattern = re.compile(r'(\./(?:' + "|".join(map(re.escape, sorted(versioned)))
                     + r'))(?:\?v=[a-f0-9]+)?(?=["\x27])')
for name in ("index.html", "app.js", "vegan.mjs", "manifest.webmanifest"):
    path = site / name
    text = pattern.sub(r"\1?v=" + version, path.read_text(encoding="utf-8"))
    path.write_text(text, encoding="utf-8", newline="\n")

assets = {}
for path, name in zip(files, paths):
    digest = base64.b64encode(hashlib.sha256(path.read_bytes()).digest()).decode()
    url = name + ("?v=" + version if name in versioned else "")
    assets[url] = "sha256-" + digest

template = (scripts / "sw.template.js").read_text(encoding="utf-8")
(site / "sw.js").write_text(template.replace("__VERSION__", version)
                            .replace("__ASSETS__", json.dumps(assets, indent=2)),
                            encoding="utf-8", newline="\n")
