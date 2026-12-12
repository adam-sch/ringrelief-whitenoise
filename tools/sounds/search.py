"""Find Freesound candidates (CC0 / CC-BY, stereo, lossless) and rank them.

Usage: FS_KEY=<api key> search.py OUT.json [--exclude ID,...] QUERY...

Each query runs with three sort orders (relevance, downloads, rating). Results that
mention unwanted events (thunder, birds, voices, traffic, music, processing) are
dropped. The rest are ranked by a rating smoothed toward 3.5, plus log downloads, and
written to OUT.json with the metadata the catalog's credit needs. The key is read from
the environment only.
"""

import argparse
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request

FIELDS = (
    "id,name,url,license,duration,channels,samplerate,type,avg_rating,num_ratings,"
    "num_downloads,username,tags,description,previews,filesize"
)
FILTER = (
    'license:("Creative Commons 0" OR "Attribution") duration:[90 TO 1800] '
    "channels:2 samplerate:[44100 TO *] type:(wav OR flac OR aiff)"
)
EXCLUDE_WORDS = " -thunder -bird -birds -birdsong -voice -voices -talking -music -traffic -car"
BAD = (
    r"thunder|storm|lightning|bird|voice|talk|speech|people|crowd|child|dog|bark|music|"
    r"song\b|guitar|piano|traffic|\bcar\b|cars\b|siren|horn|footstep|walk|door|bell|church|"
    r"frog|toad|owl|rooster|synth|generated|processed|granular|reverse|pitch.?shift|"
    r"binaural|meditation|plane|helicopter|train|fire\b|campfire|crackl"
)


def search(key, query, sort):
    params = {
        "query": query + EXCLUDE_WORDS,
        "filter": FILTER,
        "sort": sort,
        "fields": FIELDS,
        "page_size": "40",
    }
    url = "https://freesound.org/apiv2/search/text/?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": f"Token {key}"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.load(response)["results"]


def score(s):
    rating = (s["avg_rating"] * s["num_ratings"] + 3.5 * 3) / (s["num_ratings"] + 3)
    return rating + 0.35 * math.log10(1 + s["num_downloads"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("queries", nargs="+")
    ap.add_argument("--exclude", default="", help="comma-separated Freesound ids to skip")
    args = ap.parse_args()
    key = os.environ["FS_KEY"]
    skip = {int(i) for i in args.exclude.split(",") if i}

    found = {}
    for query in args.queries:
        for sort in ("score", "downloads_desc", "rating_desc"):
            for s in search(key, query, sort):
                text = " ".join([s["name"], " ".join(s["tags"]), s.get("description") or ""])
                if s["id"] in skip or re.search(BAD, text.lower()):
                    continue
                found.setdefault(s["id"], s)
            time.sleep(1.1)  # stay well under the API's 60 requests/minute

    ranked = sorted(found.values(), key=score, reverse=True)
    json.dump(ranked, open(args.out, "w"), indent=1)
    for s in ranked[:40]:
        lic = "CC0" if "zero" in s["license"] else "BY"
        print(
            f"{s['id']:>7} {score(s):.2f} {s['avg_rating']:.1f}x{s['num_ratings']:<3} "
            f"dl={s['num_downloads']:<6} {s['duration']:6.0f}s {lic:3} {s['name'][:60]}"
        )
    print("total", len(ranked))


if __name__ == "__main__":
    main()
