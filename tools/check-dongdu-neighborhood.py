# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2,<3"]
# ///
"""Recompute XM-016 overlap and courtyard crossings from the shipped data."""
import itertools
import json
from pathlib import Path
import re
import struct

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text())


def polygon(rings):
    return Polygon(rings[0], rings[1:]).buffer(0)


def city_footprints(path):
    data = (ROOT / path).read_bytes()
    assert data[:4] == b"XMC1", path
    count = struct.unpack_from("<I", data, 4)[0]
    cursor = 8
    for _ in range(count):
        ring_count = struct.unpack_from("<H", data, cursor + 6)[0]
        cursor += 8
        rings = []
        for _ in range(ring_count):
            count = struct.unpack_from("<H", data, cursor)[0]
            cursor += 2
            end = cursor + count * 4
            rings.append([[x / 2, z / 2] for x, z in struct.iter_unpack("<hh", data[cursor:end])])
            cursor = end
        if rings and len(rings[0]) >= 3:
            yield rings
    assert cursor == len(data), path


def key(rings):
    return tuple(tuple(tuple(point) for point in ring) for ring in rings)


survey = read("src/dongdu-neighborhood-survey.json")
sea = read("src/sea-world-survey.json")
owns = {b["id"]: polygon(b["rings"]) for group in survey["groups"].values() for b in group}
our_area = unary_union(list(owns.values()))
protect = {b["name"]: polygon([b["ring"]]) for b in sea["volumes"]}
protect["2026P12"] = polygon([sea["site5"]])
layout = (ROOT / "src/mall-landmark-layout.js").read_text()
for name in ["seaMall", "seaAnnex", "seaDeck"]:
    literal = re.search(rf"export const {name}\s*=\s*(\[.*?\]);", layout, re.S)[1]
    protect[name] = polygon([json.loads(re.sub(r",\s*\]", "]", literal))])
for name, shape in protect.items():
    assert our_area.intersection(shape).area < .01, name
for (left, a), (right, b) in itertools.combinations(owns.items(), 2):
    assert a.intersection(b).area < .01, (left, right)

anchors = {
    "w539711853": [-5476.81, -814.25],  # CTBUH WGS84 record
    "w539949229": [-5386.40, -713.56],  # 29 Donggang North Road, converted map point
}
for name, point in anchors.items():
    assert owns[name].covers(Point(point)), name

retire = {key(b["rings"]) for b in survey["retire"]}
trim = {key(b["rings"]): b["keep"] for b in survey["trim"]}
assert not (retire | trim.keys()).intersection(key(b["rings"]) for b in sea["retire"])
near = box(-5630, -1090, -4700, -420)
remaining = []
trimmed = []
seen = set()
for filename in ["city-layout.bin", "island-footprints.bin"]:
    for rings in city_footprints("public/geo/" + filename):
        if not any(near.covers(Point(p)) for p in rings[0]):
            continue
        k = key(rings)
        seen.add(k)
        if k in retire:
            continue
        if k in trim:
            before = polygon(rings)
            after = unary_union([polygon(piece) for piece in trim[k]])
            trimmed.append({
                "previousOverlapSqM": round(before.intersection(our_area).area, 2),
                "retainedSqM": round(after.area, 2),
                "currentOverlapSqM": round(after.intersection(our_area).area, 4),
            })
            remaining.append(after)
        else:
            remaining.append(polygon(rings))
assert retire | trim.keys() <= seen
remaining = unary_union(remaining)
overlap = our_area.intersection(remaining).area
# Allow a sub-decimetre edge sliver from the 0.5 m source quantization.
assert overlap < .02, overlap

results = {}
for p in survey["paths"]:
    if p["id"] not in ("east-court", "west-court"):
        continue
    line = LineString(p["points"])
    footprint = line.buffer(p["width"] / 2)
    collisions = footprint.intersection(our_area.union(remaining))
    inside = line.intersection(our_area.union(remaining)).length
    assert collisions.area < .01 and inside < .01, p["id"]
    results[p["id"]] = {"lengthM": round(line.length, 2), "insideBuildingM": round(inside, 3),
                       "overlappingPavingSqM": round(collisions.area, 3)}
assert len(results) == 2
print(json.dumps({
    "footprints": len(owns),
    "officeAnchors": anchors,
    "xm013OverlapSqM": round(our_area.intersection(unary_union(list(protect.values()))).area, 4),
    "ordinaryOverlapSqM": round(overlap, 4),
    "ordinaryTrim": trimmed,
    "courtyardPaths": results,
}, ensure_ascii=False, indent=2))
