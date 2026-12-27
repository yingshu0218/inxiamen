# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "shapely>=2.1,<3", "Pillow>=9"]
# ///
"""Measure ground buildings against the actual streamed near and mid streets.

Export city.json with check-island-footprints.mjs --city-block-source=...
Then run python tools/audit-island-alleys.py city.json contacts.csv.
A visual intersection is a review candidate. It does not imply a collision.
"""
import argparse
import csv
from collections import defaultdict
import hashlib
import math
from pathlib import Path
import runpy
import subprocess
import tempfile

import numpy as np
import shapely as s

tools = Path(__file__).resolve().parent
clearance = runpy.run_path(str(tools / "audit-island-clearance.py"))
read, geo = clearance["read"], clearance["GEO"]
levels = ("near", "mid")


def triangles(path):
    blocks = defaultdict(list)
    with path.open("rb") as stream:
        while header := stream.read(8):
            index, n = np.frombuffer(header, "<f4")
            assert index in (0, 1) and n > 0 and n == int(n)
            data = np.frombuffer(stream.read(int(n) * 36), "<f4").reshape(int(n), 3, 3)
            assert np.isfinite(data).all()
            blocks[levels[int(index)]].append(data)
    return {level: np.concatenate(blocks[level]).astype(float) for level in levels}


def street_mesh(checkout):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "streets.bin"
        subprocess.run(["node", tools / "export-island-alleys.mjs", path, checkout], check=True)
        return triangles(path)


def intersections(shapes, ids, ground, top, streets):
    polygons = s.polygons(streets[:, :, [0, 2]])
    valid = s.area(polygons) > 1e-8
    polygons, streets = polygons[valid], streets[valid]
    i, j = s.STRtree(polygons).query(shapes[ids], predicate="intersects")
    i = ids[i]
    y = streets[j, :, 1]
    select = (y.max(axis=1) > ground[i] - 1) & (y.min(axis=1) < top[i])
    i, j = i[select], j[select]
    cuts = s.intersection(shapes[i], polygons[j])
    pieces = defaultdict(list)
    for k in np.flatnonzero(s.area(cuts) > 1e-8):
        # On a sloping segment check the level at the overlap itself. A
        # flyover can pass a wall without either end being over the building.
        x, height, z = streets[j[k]].T
        plane = np.linalg.solve(np.column_stack((x, z, np.ones(3))), height)
        elevations = s.get_coordinates(cuts[k]) @ plane[:2] + plane[2]
        if elevations.max() >= ground[i[k]] - 1 and elevations.min() <= top[i[k]]:
            pieces[i[k]].append(cuts[k])
    return {idx: s.union_all(parts) for idx, parts in pieces.items()}


def audit(source, ledger, mesh):
    manifest = read(geo / "city-blocks/manifest.json")
    assert hashlib.sha256(source.read_bytes()).hexdigest() == manifest["sourceSHA256"], "stale export"
    records = read(source)["bodies"]
    volumes = [item["volume"] for item in records]
    ground = np.array([v["ground"][0] for v in volumes])
    top = np.array([v["ground"][1] + v["height"] for v in volumes])
    island = clearance["footprint"]([read(geo / "islands.json")["xiamen"]])
    groups = defaultdict(list)
    for i, v in enumerate(volumes):
        key = "_".join(str(math.floor(v[c] / manifest["cellMeters"])) for c in ("x", "z"))
        groups[key].append((i, records[i]))
    assert set(groups) == {tile["id"] for tile in manifest["tiles"]}
    hits = {}
    for level in levels:
        shapes = np.empty(len(records), dtype=object)
        for tile in manifest["tiles"]:
            group = groups[tile["id"]]
            installed = clearance["installed"](tile, level, group)
            for (i, _), poly in zip(group, installed, strict=True):
                shapes[i] = poly
        if level == "near":
            inside = s.contains(island, s.centroid(shapes))
            ids = np.flatnonzero(inside & np.array([not v.get("base") for v in volumes]))
        hits[level] = intersections(shapes, ids, ground, top, mesh[level])
    rows = []
    for i in sorted(set().union(*hits.values())):
        patches = [hits[level].get(i, s.Polygon()) for level in levels]
        areas = [round(p.area, 8) for p in patches]
        main = max(patches, key=lambda p: p.area)
        point = max(s.get_parts(main), key=lambda p: p.area).representative_point()
        rows.append([i, *areas, round(118.125 + point.x / 101220, 7),
                     round(24.48 - point.y / 111100, 7), volumes[i]["height"], volumes[i]["use"]])
    with ledger.open("w", encoding="utf-8-sig", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(["体量编号", "近景㎡", "中景㎡", "交面内点经度", "交面内点纬度", "高度m", "用途码"])
        writer.writerows(sorted(rows, key=lambda r: -max(r[1:3])))
    print(manifest["revision"], len(ids), "ground volumes,", len(rows), "street contacts",
          {level: len(items) for level, items in hits.items()})


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("ledger", type=Path)
    args = cli.parse_args()
    audit(args.source, args.ledger, street_mesh(tools.parent))
