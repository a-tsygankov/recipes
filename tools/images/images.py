#!/usr/bin/env python3
"""Find, review and store openly licensed photos for Infusion Lab recipes.

Workflow (see docs/adding-recipes.md):
    python tools/images/images.py search  <slug>...          # Openverse + Wikimedia Commons candidates
    python tools/images/images.py sheets  <slug>...          # labelled contact sheets for visual screening
    python tools/images/images.py pick    <slug> <idx>...    # shortlist by contact-sheet index (first = cover)
    python tools/images/images.py review  [<slug>...]        # HTML page for the owner to reject/add/cover
    python tools/images/images.py decide  <decisions.json>   # apply the review page's exported decisions
    python tools/images/images.py store   <slug>...          # download, re-encode, update site/photos.json

Working data lives in .image-work/ (git-ignored). Only `store` writes into site/.
Requires Python 3.10+ and Pillow (pip install Pillow).
"""
import argparse, concurrent.futures as cf, html, io, json, pathlib, re, sys, time
import urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
WORK = ROOT / ".image-work"
QUERIES = pathlib.Path(__file__).with_name("queries.json")
CANDS, PICKS = WORK / "candidates.json", WORK / "picks.json"
UA = "InfusionLab-image-tool/1.0 (personal recipe site)"
KINDS = ("drink", "ingredient", "serving")
FULL, SMALL = 1200, 480                 # stored long-side sizes: <n>.jpg and <n>-s.jpg


# ---------- helpers ----------
def load(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default

def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

def recipes():
    return json.loads((SITE / "recipes.json").read_text(encoding="utf-8"))

def slugs_or_all(slugs):
    known = [r["slug"] for r in recipes()]
    bad = [s for s in slugs if s not in known]
    if bad: sys.exit(f"Unknown slug(s): {', '.join(bad)}. Add the recipe to site/recipes.json first.")
    return slugs or known

def http(url, timeout=60, limit=60_000_000, tries=5):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read(limit)
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(10 * (attempt + 1))
    raise RuntimeError("rate limited")

def clean(v):
    return html.unescape(re.sub(r"<[^>]*>", " ", v or "")).strip()


# ---------- search ----------
def openverse(q, n=5):
    url = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode({"q": q, "page_size": 20, "mature": "false"})
    out = []
    for r in json.loads(http(url, 30))["results"]:
        if not r.get("license") or (r.get("width") or 999) < 500: continue
        out.append({"id": r["id"], "title": r.get("title"), "thumb": r["thumbnail"], "url": r["url"],
                    "landing": r.get("foreign_landing_url"), "creator": r.get("creator"),
                    "license": r["license"], "license_version": r.get("license_version"),
                    "license_url": r.get("license_url"), "provider": r.get("provider"),
                    "w": r.get("width"), "h": r.get("height"), "src": "ov"})
        if len(out) >= n: break
    return out

def commons(q, n=4):
    params = dict(action="query", format="json", formatversion=2, generator="search", gsrnamespace=6,
                  gsrsearch=q + " filetype:bitmap", gsrlimit=12, prop="imageinfo",
                  iiprop="url|mime|size|extmetadata", iiurlwidth=500,
                  iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl")
    data = json.loads(http("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params), 30))
    out = []
    for p in sorted(data.get("query", {}).get("pages", []), key=lambda p: p.get("index", 0)):
        ii = (p.get("imageinfo") or [{}])[0]; m = ii.get("extmetadata", {})
        val = lambda k: clean(m.get(k, {}).get("value", ""))
        lic = val("LicenseShortName")
        if ii.get("mime") not in ("image/jpeg", "image/png", "image/webp") or ii.get("width", 0) < 500: continue
        if not re.search(r"CC|public domain|PD", lic, re.I): continue
        out.append({"id": "wm-" + str(p["pageid"]), "title": p["title"], "thumb": ii.get("thumburl"), "url": ii.get("url"),
                    "landing": ii.get("descriptionurl"), "creator": val("Artist") or "Wikimedia Commons",
                    "license": lic, "license_version": "", "license_url": val("LicenseUrl"), "provider": "wikimedia",
                    "w": ii.get("width"), "h": ii.get("height"), "src": "wm"})
        if len(out) >= n: break
    return out

def default_queries(r):
    en, ru = r["name"]["en"], r["name"]["ru"]
    return [["drink", f"{en} liqueur"], ["drink", f"{ru} настойка"], ["ingredient", r["photoQuery"]],
            ["serving", f"{en} cocktail"]]

def cmd_search(a):
    table, cands = load(QUERIES, {}), load(CANDS, {})
    for r in recipes():
        s = r["slug"]
        if s not in a.slugs: continue
        qs = [q.split(":", 1) for q in a.query] if a.query else table.get(s) or default_queries(r)
        lst = cands.get(s, [])
        seen = {c["id"] for c in lst} | {(c.get("landing") or "").split("?")[0] for c in lst}
        for kind, q in qs:
            if kind not in KINDS: sys.exit(f"Query kind must be one of {KINDS}: {kind}:{q}")
            for source in (openverse, commons):
                try: found = source(q)
                except Exception as e: print("  !", source.__name__, q, e); found = []
                for c in found:
                    key = (c.get("landing") or "").split("?")[0]
                    if c["id"] in seen or key in seen: continue
                    seen |= {c["id"], key}
                    c.update(kind=kind, query=q, idx=len(lst)); lst.append(c)
                time.sleep(1.5)
        cands[s] = lst
        dump(CANDS, cands)
        print(f"{s}: {len(lst)} candidates")


# ---------- thumbnails / contact sheets ----------
def thumb_path(c): return WORK / "thumbs" / (re.sub(r"[^\w-]", "_", c["id"]) + ".img")

def fetch_thumb(c):
    from PIL import Image
    p = thumb_path(c)
    if p.exists() and p.stat().st_size: return True
    p.parent.mkdir(parents=True, exist_ok=True)
    for u in (c.get("thumb"), c.get("url")):
        if not u: continue
        try:
            data = http(u, 30, 15_000_000); Image.open(io.BytesIO(data)).verify()
            p.write_bytes(data); time.sleep(0.5); return True
        except Exception:
            pass
    return False

def cmd_sheets(a):
    from PIL import Image, ImageDraw, ImageFont
    cands = load(CANDS, {})
    try: font = ImageFont.truetype("arialbd.ttf", 22)
    except OSError: font = ImageFont.load_default()
    for s in a.slugs:
        lst = cands.get(s, [])
        with cf.ThreadPoolExecutor(2) as ex: ok = list(ex.map(fetch_thumb, lst))
        for c, good in zip(lst, ok): c["bad"] = not good
        lst = [c for c in lst if not c["bad"]]
        if not lst: print(f"{s}: no candidates, run search first"); continue
        cell, cols = 200, 6
        sheet = Image.new("RGB", (cols * cell, -(-len(lst) // cols) * cell), "white"); d = ImageDraw.Draw(sheet)
        for i, c in enumerate(lst):
            x, y = (i % cols) * cell, (i // cols) * cell
            im = Image.open(thumb_path(c)).convert("RGB"); im.thumbnail((cell - 4, cell - 4)); sheet.paste(im, (x + 2, y + 2))
            d.rectangle([x, y, x + 64, y + 28], fill="black")
            d.text((x + 4, y + 2), f"{c['idx']}{c['kind'][0].upper()}", fill="yellow", font=font)
        out = WORK / "sheets" / f"{s}.jpg"; out.parent.mkdir(parents=True, exist_ok=True); sheet.save(out, quality=80)
        print(f"{s}: {out}  (label = index + D/I/S kind)")
    dump(CANDS, cands)


# ---------- shortlist & owner review ----------
def cmd_pick(a):
    cands, picks = load(CANDS, {}), load(PICKS, {})
    byidx = {c["idx"]: c for c in cands.get(a.slug, [])}
    missing = [i for i in a.idx if i not in byidx]
    if missing: sys.exit(f"No candidate index {missing} for {a.slug}")
    picks[a.slug] = [byidx[i]["id"] for i in a.idx]
    dump(PICKS, picks); print(f"{a.slug}: {len(a.idx)} picked, cover = #{a.idx[0]}")

def cmd_review(a):
    cands, picks, rs = load(CANDS, {}), load(PICKS, {}), recipes()
    keep = ("id", "kind", "title", "thumb", "url", "landing", "creator", "license", "license_version", "provider", "query")
    data = []
    for r in rs:
        s = r["slug"]
        if s not in a.slugs: continue
        byid = {c["id"]: c for c in cands.get(s, [])}
        short = [{k: byid[i].get(k) for k in keep} for i in picks.get(s, []) if i in byid]
        others = [{k: c.get(k) for k in keep} for c in cands.get(s, []) if c["id"] not in picks.get(s, []) and not c.get("bad")]
        data.append({"slug": s, "ru": r["name"]["ru"], "en": r["name"]["en"], "short": short, "others": others})
    page = (pathlib.Path(__file__).with_name("review.html").read_text(encoding="utf-8")
            .replace("__DATA__", json.dumps(data, ensure_ascii=False)).replace("__ROUND__", str(int(time.time()))))
    out = WORK / "review" / "index.html"; out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(f"{out}\nServe it: python -m http.server 8765 --bind 127.0.0.1 --directory .image-work/review")

def cmd_decide(a):
    picks, dec = load(PICKS, {}), json.loads(pathlib.Path(a.file).read_text(encoding="utf-8"))
    for s, d in dec.get("decisions", dec).items():
        lst = [i for i in picks.get(s, []) if i not in d.get("rej", [])] + [i for i in d.get("add", []) if i not in picks.get(s, [])]
        if d.get("cover") in lst: lst.remove(d["cover"]); lst.insert(0, d["cover"])
        picks[s] = lst
        print(f"{s}: {len(lst)} kept" + ("  <-- under 3, search more" if len(lst) < 3 else ""))
    dump(PICKS, picks)


# ---------- store into the site ----------
def sources(c):
    url = (c.get("url") or "").split("?")[0]
    m = re.match(r"https://upload\.wikimedia\.org/wikipedia/commons/(\w/\w\w)/([^/]+)$", url)
    if m:  # cached standard-width thumbnails first; originals are heavily rate-limited
        for step in (1280, 960):
            if step < (c.get("w") or 0):
                yield f"https://upload.wikimedia.org/wikipedia/commons/thumb/{m[1]}/{m[2]}/{step}px-{m[2]}"
    if url: yield url
    if c.get("thumb"): yield c["thumb"]

def license_of(c):
    lic, ver, url = c.get("license") or "", c.get("license_version") or "", c.get("license_url") or ""
    if re.fullmatch(r"[a-z-]+", lic):  # Openverse slug: by, by-sa, by-nc-nd, cc0, pdm
        lic = "Public Domain Mark" if lic == "pdm" else (("CC0" if lic == "cc0" else "CC " + lic.upper()) + " " + ver).strip()
    if not url:
        url = "https://creativecommons.org/publicdomain/" + ("zero/1.0/" if "CC0" in lic else "mark/1.0/")
    return lic, url

def cmd_store(a):
    from PIL import Image, ImageOps
    cands, picks, rs = load(CANDS, {}), load(PICKS, {}), recipes()
    old = load(SITE / "photos.json", {})
    manifest = {r["slug"]: old[r["slug"]] for r in rs if isinstance(old.get(r["slug"]), list)}
    for s in a.slugs:
        if not picks.get(s): print(f"{s}: nothing picked, skipped"); continue
        byid = {c["id"]: c for c in cands.get(s, [])}
        folder = SITE / "photos" / s; folder.mkdir(parents=True, exist_ok=True)
        for f in folder.glob("*.jpg"): f.unlink()
        items = []
        for cid in picks[s]:
            c, im = byid[cid], None
            for u in sources(c):
                try:
                    im = Image.open(io.BytesIO(http(u, tries=2))); im.load()
                    im = ImageOps.exif_transpose(im).convert("RGB")   # re-encode: drops metadata
                    if max(im.size) >= 400: break
                except Exception as e:
                    print("  retry", cid, e); im = None
                time.sleep(1)
            if im is None: print("  FAILED", cid); continue
            n = len(items) + 1
            for name, side in ((f"{n}.jpg", FULL), (f"{n}-s.jpg", SMALL)):
                out = im.copy(); out.thumbnail((side, side), Image.LANCZOS)
                out.save(folder / name, "JPEG", quality=82, optimize=True, progressive=True)
                if side == FULL: w, h = out.size
            lic, lic_url = license_of(c)
            items.append({"file": f"./photos/{s}/{n}.jpg", "thumb": f"./photos/{s}/{n}-s.jpg", "w": w, "h": h,
                          "kind": c["kind"], "artist": (c.get("creator") or "Unknown")[:80],
                          "license": lic, "licenseUrl": lic_url, "source": c["landing"]})
            time.sleep(0.7)
        manifest[s] = items
        ordered = {r["slug"]: manifest[r["slug"]] for r in rs if r["slug"] in manifest}
        (SITE / "photos.json").write_text(json.dumps(ordered, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"{s}: {len(items)} stored")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search"); s.add_argument("slugs", nargs="*")
    s.add_argument("--query", action="append", default=[], help='override queries, e.g. --query "drink:quince liqueur"')
    sub.add_parser("sheets").add_argument("slugs", nargs="*")
    s = sub.add_parser("pick"); s.add_argument("slug"); s.add_argument("idx", nargs="+", type=int)
    sub.add_parser("review").add_argument("slugs", nargs="*")
    sub.add_parser("decide").add_argument("file")
    sub.add_parser("store").add_argument("slugs", nargs="*")
    a = p.parse_args()
    if hasattr(a, "slugs"): a.slugs = slugs_or_all(a.slugs)
    {"search": cmd_search, "sheets": cmd_sheets, "pick": cmd_pick, "review": cmd_review,
     "decide": cmd_decide, "store": cmd_store}[a.cmd](a)

if __name__ == "__main__":
    main()
