"""Search Freesound by category and download the originals into a local library.

Usage: grab.py LIBRARY_DIR [--per-category N] [--tranches T] [--max-mb MB] [--only CAT,...]
               [--dry-run]

For each category below, runs its queries (two sort orders each), keeps CC0 / CC-BY,
stereo, lossless recordings of 1.5–20 minutes that don't mention unwanted events,
ranks them like search.py, and downloads the top N originals to
LIBRARY_DIR/<category>/<id>.<type>. Metadata for the credits goes to
LIBRARY_DIR/index.json.

Downloads go in tranches, best first: with N = 9 and T = 3, the top 3 of every
category download before any category's 4th, so if the run is cut short (a download
limit, a restart) the library still holds the best of each category. Safe to re-run: finished files are skipped, so it resumes
after an interruption, and `--per-category` can be raised to fetch more.

Sounds already in src/data/sounds.js are skipped. Credentials are read from
~/.config/freesound/: `key` (or FS_KEY) for search, `token.json` (OAuth2 access token)
for downloads. Downloads run four at a time and back off on HTTP 429.
"""

import argparse
import concurrent.futures
import json
import math
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://freesound.org/apiv2"
CONFIG = pathlib.Path.home() / ".config" / "freesound"
REPO = pathlib.Path(__file__).resolve().parents[2]

FIELDS = (
    "id,name,url,license,duration,channels,samplerate,type,avg_rating,num_ratings,"
    "num_downloads,username,tags,description,filesize"
)
FILTER = (
    'license:("Creative Commons 0" OR "Attribution") duration:[90 TO 1200] '
    "channels:2 samplerate:[44100 TO *] type:(wav OR flac OR aiff)"
)
# Never wanted in a sleep / masking loop, whatever the category.
BAD = (
    r"voice|talk|speech|speak|people|crowd|child|baby|kids|laugh|dog|bark|music|song\b|"
    r"guitar|piano|siren|horn\b|alarm|footstep|synth|generated|processed|granular|"
    r"reverse|pitch.?shift|binaural|meditation|radio|tv\b|announcement|scream|gun|explosion"
)

# category: (queries, extra words to reject in that category)
CATEGORIES = {
    "rain": (["rain on roof", "rain tent", "rain window", "steady rain", "rain forest"], r"thunder|bird|traffic|car\b"),
    "thunder": (["distant thunder rain", "rolling thunder rain"], r"bird|traffic"),
    "ocean": (["ocean waves", "waves beach", "surf shore", "waves pebbles"], r"bird|gull|traffic|boat engine"),
    "stream": (["stream", "brook", "creek water", "river flowing"], r"bird|traffic"),
    "waterfall": (["waterfall"], r"bird|traffic"),
    "wind": (["wind trees", "wind howling", "wind grass", "wind blowing"], r"bird|traffic|chime"),
    "fire": (["fireplace crackling", "campfire"], r"bird|traffic"),
    "fan": (["fan", "electric fan", "air conditioner", "ventilation hum", "air purifier"], r"bird|traffic"),
    "appliance": (["washing machine", "clothes dryer", "dishwasher", "refrigerator hum"], r"beep|bird"),
    "vehicle": (["train interior", "airplane cabin", "car interior highway", "ship engine room", "bus interior"], r"announcement|beep|bird|sci.?fi|take.?off|taxi|landing"),
    "shower": (["shower", "bath filling", "running water tap"], r"bird"),
    "night": (["night ambience crickets", "frogs night", "summer night insects"], r"traffic|car\b"),
    "forest": (["forest ambience", "jungle ambience", "rainforest"], r"traffic|car\b|chainsaw"),
    "underwater": (["underwater", "underwater ambience"], r"bird|monster|drone|toy|sfx|dolphin|whale"),
    "purr": (["cat purring"], r"heat|eat|meow|food"),
    "heartbeat": (["heartbeat", "womb sound"], r"monitor|flatline|fast"),
    "hum": (["room tone", "city night distant", "distant traffic hum night"], r"drone|sci.?fi|space|cave|fluorescent|buzz"),
}


def read_key():
    return os.environ.get("FS_KEY") or (CONFIG / "key").read_text().strip()


def read_token():
    return json.loads((CONFIG / "token.json").read_text())["access_token"]


def catalog_ids():
    text = (REPO / "src" / "data" / "sounds.js").read_text()
    return {int(i) for i in re.findall(r"freesound\.org/people/[^/]+/sounds/(\d+)", text)}


def search(key, query, sort):
    params = {"query": query, "filter": FILTER, "sort": sort, "fields": FIELDS, "page_size": "50"}
    url = f"{API}/search/text/?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": f"Token {key}"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.load(response)["results"]
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(60 * (attempt + 1))
    raise RuntimeError(f"search kept failing: {query}")


def score(s):
    rating = (s["avg_rating"] * s["num_ratings"] + 3.5 * 3) / (s["num_ratings"] + 3)
    return rating + 0.35 * math.log10(1 + s["num_downloads"])


def pick(key, per_category, max_bytes, only, skip):
    chosen = {}
    for category, (queries, extra) in CATEGORIES.items():
        if only and category not in only:
            continue
        bad = re.compile(BAD + (f"|{extra}" if extra else ""))
        found = {}
        for query in queries:
            for sort in ("score", "downloads_desc"):
                for s in search(key, query, sort):
                    text = " ".join([s["name"], " ".join(s["tags"]), s.get("description") or ""])
                    if s["id"] in skip or s["id"] in chosen or s["filesize"] > max_bytes:
                        continue
                    if bad.search(text.lower()):
                        continue
                    found.setdefault(s["id"], s)
                time.sleep(1.1)  # the API allows 60 requests a minute
        ranked = sorted(found.values(), key=score, reverse=True)[:per_category]
        for rank, s in enumerate(ranked):
            chosen[s["id"]] = {**s, "category": category, "rank": rank}
        print(f"{category}: {len(ranked)} of {len(found)}", flush=True)
    return chosen


def download(entry, library, token):
    folder = library / entry["category"]
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{entry['id']}.{entry['type']}"
    if path.exists() and path.stat().st_size == entry["filesize"]:
        return "have", path
    part = path.with_suffix(path.suffix + ".part")
    req = urllib.request.Request(
        f"{API}/sounds/{entry['id']}/download/", headers={"Authorization": f"Bearer {token}"}
    )
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=120) as response, open(part, "wb") as out:
                while chunk := response.read(1 << 20):
                    out.write(chunk)
            if part.stat().st_size != entry["filesize"]:
                raise OSError(f"size {part.stat().st_size} != {entry['filesize']}")
            part.rename(path)
            return "got", path
        except urllib.error.HTTPError as error:
            if error.code in (401, 403):
                raise RuntimeError(f"auth failed ({error.code}); refresh token.json") from error
            time.sleep(60 if error.code == 429 else 10 * (attempt + 1))
        except (OSError, urllib.error.URLError):
            time.sleep(10 * (attempt + 1))
    return "failed", path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("library", type=pathlib.Path)
    ap.add_argument("--per-category", type=int, default=8)
    ap.add_argument("--tranches", type=int, default=3)
    ap.add_argument("--max-mb", type=float, default=120)
    ap.add_argument("--only", default="", help="comma-separated categories")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    library = args.library
    library.mkdir(parents=True, exist_ok=True)
    index_path = library / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {}
    only = {c for c in args.only.split(",") if c}

    chosen = pick(read_key(), args.per_category, args.max_mb * 1e6, only, catalog_ids())
    for sound_id, entry in chosen.items():
        index.setdefault(str(sound_id), entry)
    index_path.write_text(json.dumps(index, indent=1))
    total = sum(e["filesize"] for e in chosen.values())
    print(f"{len(chosen)} sounds, {total / 1e9:.1f} GB", flush=True)
    if args.dry_run:
        return

    token = read_token()
    size = math.ceil(args.per_category / args.tranches)
    for tranche in range(args.tranches):
        batch = [e for e in chosen.values() if e["rank"] // size == tranche]
        print(f"tranche {tranche + 1}/{args.tranches}: {len(batch)} sounds, "
              f"{sum(e['filesize'] for e in batch) / 1e9:.1f} GB", flush=True)
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            jobs = [pool.submit(download, e, library, token) for e in batch]
            for job in concurrent.futures.as_completed(jobs):
                status, path = job.result()
                print(status, path.relative_to(library), flush=True)


if __name__ == "__main__":
    sys.exit(main())
