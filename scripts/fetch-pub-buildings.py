"""Find each pub's building outline in OpenStreetMap, for the coloured 3D pub buildings.

A pub mapped as a building outline is used as-is; a pub mapped as a point takes the building
it sits inside (or the nearest one within 15 m). Writes public/map/pub-buildings.geojson.
"""
import json, math, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": "cardiff-pub-tracker-data/0.1"}
pubs = [p for p in json.loads((ROOT / "src/data/pubs.json").read_text(encoding="utf-8"))["pubs"] if p["osmId"]]

nodes = [p for p in pubs if p["osmId"].startswith("node/")]
ways = [p for p in pubs if p["osmId"].startswith("way/")]
q = "[out:json][timeout:120];("
q += "way(id:%s);" % ",".join(p["osmId"].split("/")[1] for p in ways)
q += "node(id:%s);" % ",".join(p["osmId"].split("/")[1] for p in nodes)
q += "".join(f'way(around:15,{p["lat"]},{p["lon"]})["building"];' for p in nodes)
q += ");out tags geom;"

for i in range(6):
    try:
        req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                                     urllib.parse.urlencode({"data": q}).encode(), UA)
        els = json.load(urllib.request.urlopen(req, timeout=180))["elements"]
        break
    except Exception as e:
        print("retry", e); time.sleep(20 * (i + 1))
else:
    raise SystemExit("Overpass failed")

def ring(e):
    return [[g["lon"], g["lat"]] for g in e["geometry"]]

def inside(pt, r):
    x, y = pt; c = False
    for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c

def dist(pt, r):
    lat0 = math.radians(pt[1])
    return min(math.hypot((x - pt[0]) * math.cos(lat0), y - pt[1]) * 111320 for x, y in r)

# Chain colours, taken from each chain's sign/logo; other pubs use the app's own colours.
CHAIN_COLOUR = {"Q6109362": "#1e1c1f", "Q3107294": "#c8102e"}  # Wetherspoon, Brains
OPERATOR = {"Brains": "Q3107294", "S.A. Brain & Co": "Q3107294"}
tags = {f"{e['type']}/{e['id']}": e.get("tags", {}) for e in els}

def colour(p):
    t = tags.get(p["osmId"], {})
    return CHAIN_COLOUR.get(t.get("brand:wikidata") or OPERATOR.get(t.get("operator")), "")

def height(t):
    try:
        if "height" in t: return float(t["height"].split()[0])
        if "building:levels" in t: return float(t["building:levels"]) * 3.2 + 1.5
    except ValueError:
        pass
    return 8.0

by_id = {f"way/{e['id']}": e for e in els if e["type"] == "way" and "geometry" in e}
buildings = [e for e in by_id.values() if "building" in e.get("tags", {})]
features = []
for p in pubs:
    e = by_id.get(p["osmId"])
    if not e:
        pt = [p["lon"], p["lat"]]
        hits = [b for b in buildings if inside(pt, ring(b))] or \
               sorted((b for b in buildings if dist(pt, ring(b)) < 15), key=lambda b: dist(pt, ring(b)))[:1]
        e = hits[0] if hits else None
    if not e: continue
    r = ring(e)
    if r[0] != r[-1]: r.append(r[0])
    features.append({"type": "Feature", "properties": {"id": p["id"], "height": round(height(e.get("tags", {})), 1), "color": colour(p)},
                     "geometry": {"type": "Polygon", "coordinates": [r]}})
out = ROOT / "public/map/pub-buildings.geojson"
out.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")))
print(f"{len(features)} of {len(pubs)} pubs have a building outline")
