#!/usr/bin/env python3
"""Resolve licensed Wikimedia Commons ingredient photos at build time.
A failed request leaves that recipe's original illustration intact.
"""
import html
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "InfusionLab/1.0 (https://github.com/a-tsygankov/recipes; Wikimedia Commons photo attribution)"
PREFERRED = {
    "pear-cardamom": "File:Pear fruits.jpg",
    "apricot": "File:Ripened Apricot Fruit (Prunus armeniaca).jpg",
    "raspberry": "File:Rubus idaeus - fruit.jpg",
    "blueberry-earl-grey": "File:Blueberry - Vaccinium myrtillus (fruit).jpg",
    "pomegranate": "File:Pomegranate fruit - whole and piece with arils.jpg",
    "quince": "File:Quince.jpg",
    "grapefruit-rosemary": "File:Pink grapefruit.jpg",
    "cucumber-dill": "File:Sliced Cucumber.jpg",
    "mango-chili": "File:Freshly cut Mango.jpg",
}
def fetch(url, limit=12_000_000):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=12) as response:
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Response too large")
        return data, response.headers.get_content_type()

def query(**kwargs):
    params = dict(action="query", format="json", formatversion=2,
                  prop="imageinfo", iiprop="url|mime|extmetadata", iiurlwidth=640,
                  iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl|AttributionRequired")
    params.update(kwargs)
    data, _ = fetch(API + "?" + urllib.parse.urlencode(params))
    pages = json.loads(data).get("query", {}).get("pages", [])
    return sorted(pages, key=lambda p: p.get("index", 0))

def clean(value):
    return html.unescape(re.sub(r"<[^>]*>", " ", value or "")).strip()

def metadata(p):
    info = p.get("imageinfo", [{}])[0]
    meta = info.get("extmetadata", {})
    val = lambda key: clean(meta.get(key, {}).get("value", ""))
    license = val("LicenseShortName")
    license_url = val("LicenseUrl")
    artist = val("Artist")
    if not re.fullmatch(r"(CC BY(?:-SA)? [1-4]\.0|CC0(?: 1\.0)?|Public domain)", license, flags=re.I):
        return None
    if not artist:
        if license.lower() not in ("public domain", "cc0", "cc0 1.0"):
            return None
        artist = "Wikimedia Commons"
    if not license_url and license.lower() == "public domain":
        license_url = "https://creativecommons.org/publicdomain/mark/1.0/"
    if not license_url.startswith(("https://creativecommons.org/", "http://creativecommons.org/")):
        return None
    mime = info.get("mime")
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        return None
    url = info.get("thumburl") or info.get("url", "")
    if not url.startswith("https://upload.wikimedia.org/"):
        return None
    source = info.get("descriptionurl", "")
    if not source.startswith("https://commons.wikimedia.org/"):
        return None
    return url, artist, license, license_url, source

def main():
    recipes = json.loads((SITE / "recipes.json").read_text())
    directory = SITE / "photos"
    directory.mkdir(exist_ok=True)
    manifest = {}
    for recipe in recipes:
        slug = recipe["slug"]
        try:
            candidates = query(titles=PREFERRED[slug]) if slug in PREFERRED else []
            if not any(metadata(p) for p in candidates):
                candidates += query(generator="search", gsrnamespace=6, gsrlimit=8,
                                    gsrsearch=recipe["photoQuery"] + " filetype:bitmap")
            for candidate in candidates:
                item = metadata(candidate)
                if item is None:
                    continue
                url, artist, license, license_url, source = item
                try:
                    data, kind = fetch(url)
                    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}.get(kind)
                    if not ext or not data:
                        continue
                    path = directory / (slug + "." + ext)
                    path.write_bytes(data)
                    manifest[slug] = {"file": "./photos/" + path.name, "artist": artist,
                                      "license": license, "licenseUrl": license_url, "source": source}
                    print("PHOTO", slug, source, flush=True)
                    break
                except Exception as exc:
                    print("Download skipped:", slug, str(exc), flush=True)
            if slug not in manifest:
                print("ILLUSTRATION", slug, flush=True)
        except Exception as exc:
            print("ILLUSTRATION", slug, str(exc), flush=True)
        time.sleep(0.25)
        (SITE / "photos.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"Photos: {len(manifest)}/{len(recipes)}; remaining recipes use original illustrations.")

if __name__ == "__main__":
    main()
