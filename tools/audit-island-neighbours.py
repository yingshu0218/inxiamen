# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "shapely>=2.1,<3"]
# ///
"""List island building pairs that overlap in any installed city tier.

Export city.json with check-island-footprints.mjs --city-block-source=...
The ledger uses indices from that exact export. Centroids and ground flags
always come from the original near records, including for simplified tiers.
"""
import argparse
from collections import defaultdict
import csv
import hashlib
import json
import math
from pathlib import Path
import runpy

import numpy as np
import shapely as s

clearance = runpy.run_path(str(Path(__file__).with_name("audit-island-clearance.py")))
read, geo = clearance["read"], clearance["GEO"]
levels = clearance["LEVELS"]
threshold = 1e-6


def contacts(shapes, ids):
    subset = shapes[ids]
    i, j = s.STRtree(subset).query(subset, predicate="intersects")
    take = i < j
    i, j = i[take], j[take]
    areas = s.area(s.intersection(subset[i], subset[j]))
    return {(int(ids[i[k]]), int(ids[j[k]])): float(areas[k])
            for k in np.flatnonzero(areas > threshold)}


def audit(source, ledger):
    manifest = read(geo / "city-blocks/manifest.json")
    assert hashlib.sha256(source.read_bytes()).hexdigest() == manifest["sourceSHA256"]
    scene = read(source)["bodies"]
    cells = defaultdict(list)
    for i, item in enumerate(scene):
        v = item["volume"]
        key = "_".join(str(math.floor(v[k] / manifest["cellMeters"])) for k in ("x", "z"))
        cells[key].append((i, item))
    assert set(cells) == {t["id"] for t in manifest["tiles"]}
    island = s.Polygon(read(geo / "islands.json")["xiamen"]).buffer(0)
    matches = {}
    for level in levels:
        shapes = np.empty(len(scene), dtype=object)
        for tile in manifest["tiles"]:
            group = cells[tile["id"]]
            for (i, _), shape in zip(group, clearance["installed"](tile, level, group), strict=True):
                shapes[i] = shape
        if level == "near":
            ground = np.array([not row["volume"].get("base") for row in scene])
            ids = np.flatnonzero(ground & s.contains(island, s.centroid(shapes)))
        matches[level] = contacts(shapes, ids)
    pairs = sorted(set().union(*matches.values()))
    with ledger.open("w", newline="", encoding="utf-8-sig") as output:
        writer = csv.writer(output)
        writer.writerow(["甲", "乙", "甲高度m", "乙高度m", *[k + "㎡" for k in levels]])
        for pair in pairs:
            heights = [round(scene[i]["volume"]["height"], 2) for i in pair]
            writer.writerow([*pair, *heights, *[round(m.get(pair, 0), 10) for m in matches.values()]])
    extra = set(pairs).difference(matches["near"])
    print(manifest["revision"], len(ids), "ground volumes",
          {level: len(hits) for level, hits in matches.items()}, "additional pairs", len(extra))
    if extra:
        raise SystemExit("Review new intersections outside the original near geometry")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("ledger", type=Path)
    args = parser.parse_args()
    audit(args.source, args.ledger)
