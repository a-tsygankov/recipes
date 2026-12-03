#!/usr/bin/env python3
"""Version local assets on Pages builds so mobile browsers cannot mix releases."""
import os, pathlib, re
site=pathlib.Path(__file__).resolve().parents[1]/"site"
version=os.environ["GITHUB_SHA"][:12]
assert re.fullmatch(r"[a-f0-9]{12}",version)
for filename in ("index.html","app.js","vegan.mjs"):
    path=site/filename
    content=path.read_text()
    content=re.sub(r'(\./(?:style\.css|app\.js|proportions\.mjs|vegan\.mjs|recipes\.json|photos\.json))(?=["\'])',r"\1?v="+version,content)
    path.write_text(content)
