# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.24", "shapely>=2.1,<3"]
# ///
"""Compare an exported city against installed blocks and drivable street triangles.

Run check-island-footprints.mjs --city-block-source=/tmp/city.json first.
Default checks the driving surface. Use --surface shoulder or --surface
service for non-driving street edges. Authored landmarks are not counted.
"""

import argparse
import csv
from collections import defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
GEO = PUBLIC / "geo"
LEVELS = ("near", "mid", "far", "collision")


def read(path):
    return json.loads(path.read_bytes())


def decode_planes(raw):
    """Undo the XMP1 transport layout before auditing original v1 triangles."""
    if raw[:4] != b"XMP1":
        return raw
    n = int.from_bytes(raw[4:8], "little")
    start = 8 + 12 * n
    assert n and start < len(raw)
    specs = np.frombuffer(raw, "<u4", count=n*3, offset=8).reshape(n, 3)
    body = bytearray(raw[start:])
    end = 0
    for spec in specs:
        offset, length, stride = map(int, spec)
        assert end <= offset and offset + length <= len(body)
        assert length and 1 <= stride <= 32 and length % stride == 0
        lanes = np.frombuffer(body, "u1", count=length, offset=offset).reshape(stride, -1)
        lanes.reshape(-1)[:] = lanes.cumsum(axis=1, dtype=np.uint8).T.ravel()
        end = offset + length
    return body


def street_faces(surface):
    """Select the actual packed triangles, in local metres."""
    data = read(ROOT / "src/streaming/street-base.json")
    packet = (GEO / "street-stream" / data["file"]).read_bytes()
    assert hashlib.sha256(packet).hexdigest()[:12] in data["file"]
    raw = decode_planes(gzip.decompress(packet))
    size = int.from_bytes(raw[:4], "little")
    header = json.loads(raw[4:4 + size])
    body = memoryview(raw)[4 + size:]
    assert header["version"] == 1 and header["size"] == len(body) and header["core"] == data["core"]

    def array(ref):
        name, offset, count = ref
        dtype = {"Float32Array": "<f4", "Uint32Array": "<u4", "Uint16Array": "<u2",
                 "Int16Array": "<i2", "Uint8Array": "u1"}
        return np.frombuffer(body, dtype=dtype[name], count=count, offset=offset)

    pieces = []
    for mesh in header["meshes"]:
        road = mesh["properties"]["userData"].get("drivable")
        if road not in ("all", "street"):
            continue
        attr = mesh["attributes"]
        triangles = array(mesh["index"]).reshape(-1, 3)
        if surface != "drive":
            if not mesh["properties"]["name"].startswith("滨海街巷"):
                continue
            # The packed palette is linear RGB. Asphalt continuations at
            # merges have a non-zero style and must keep their full width.
            vertex = triangles[:, 0]
            style = array(attr["surfaceData"][0]).reshape(-1, 2)[vertex]
            rgb = array(attr["color"][0]).reshape(-1, 3)[vertex]
            colors = [(108, 103, 81)] if surface == "shoulder" else [(47, 52, 44), (48, 50, 42)]
            selected = np.logical_or.reduce([(rgb == c).all(axis=1) for c in colors])
            triangles = triangles[selected & (style == 0).all(axis=1)]
        elif road == "street":
            style, seed = array(attr["surfaceData"][0]).reshape(-1, 2)[triangles[:, 0]].T
            triangles = triangles[np.isin(style, [29, 49, 86]) | ((style == 0) & (seed == 172))]
        pieces.append(array(attr["position"][0]).reshape(-1, 3)[triangles])
    return np.concatenate(pieces)


def streets(surface):
    points = street_faces(surface)
    polygons = sh.polygons(points[:, :, [0, 2]])
    valid = sh.area(polygons) > 1e-8
    return sh.STRtree(polygons[valid]), points[valid, :, 1].mean(axis=1)


def footprint(rings):
    shape = sh.Polygon(rings[0], rings[1:])
    return shape if shape.is_valid else shape.buffer(0)


def installed(tile, level, group):
    desc = tile[level]
    packet = (PUBLIC / desc["url"].lstrip("/")).read_bytes()
    assert len(packet) == desc["bytes"]
    data = json.loads(gzip.decompress(packet))
    assert data["level"] == level and data["id"] == tile["id"]
    rows = data["records"]
    assert len(rows) == desc["records"]
    if level != "collision":
        assert len(rows) == len(group)
        for row, (_, source) in zip(rows, group):
            if level == "near":
                assert row == {k: v for k, v in source["volume"].items() if k != "ground"}
            yield footprint(row["rings"])
    else:
        offset = 0
        for _, source in group:
            parts = source["collisions"]
            cells = rows[offset:offset + len(parts)]
            assert cells == [{"rings": p["rings"], "height": round(p["height"], 2)} for p in parts]
            offset += len(parts)
            shapes = [footprint(c["rings"]) for c in cells]
            yield shapes[0] if len(shapes) == 1 else sh.union_all(shapes)
        assert offset == len(rows)


def contacts(tree, elevations, shapes, low, top):
    # Use the same vertical interval as the baseline. Retain sub-0.01 m²
    # fragments as well. Union overlapping triangles before summing areas.
    i, j = tree.query(shapes, predicate="intersects")
    within = (elevations[j] > low[i] - 1) & (elevations[j] < top[i])
    i, j = i[within], j[within]
    cuts = sh.intersection(shapes[i], tree.geometries[j])
    hit = sh.area(cuts) > 1e-7
    result = np.zeros(len(shapes))
    for k in np.unique(i[hit]):
        result[k] = sh.union_all(cuts[(i == k) & hit]).area
    return result


def audit(source, ledger, surface):
    manifest = read(GEO / "city-blocks/manifest.json")
    assert hashlib.sha256(source.read_bytes()).hexdigest() == manifest["sourceSHA256"], "stale city export"
    island = footprint([read(GEO / "islands.json")["xiamen"]])
    cell = manifest["cellMeters"]
    groups = defaultdict(list)
    for i, item in enumerate(read(source)["bodies"]):
        v = item["volume"]
        tile = f"{math.floor(v['x']/cell)}_{math.floor(v['z']/cell)}"
        groups[tile].append((i, item))
    assert set(groups) == {tile["id"] for tile in manifest["tiles"]}
    tree, elevations = streets(surface)
    rows = []
    count = np.zeros(len(LEVELS), dtype=int)
    for tile in manifest["tiles"]:
        group = groups[tile["id"]]
        volumes = [item["volume"] for _, item in group]
        low = np.array([v["ground"][0] for v in volumes])
        top = np.array([v["ground"][1] + v["height"] for v in volumes])
        areas = []
        for level in LEVELS:
            shapes = np.array(list(installed(tile, level, group)), dtype=object)
            if level == "near":
                points = sh.centroid(shapes)
                mask = sh.contains(island, points) & np.array([not v.get("base") for v in volumes])
            overlap = contacts(tree, elevations, shapes[mask], low[mask], top[mask])
            areas.append(overlap)
        count += (np.array(areas) > 0).sum(axis=1)
        for i, overlaps in zip(np.flatnonzero(mask), zip(*areas)):
            p = points[i]
            v = volumes[i]
            rows.append([group[i][0], tile["id"], round(118.125 + p.x/101220, 7),
                         round(24.48 - p.y/111100, 7), round(v["height"], 3), v["use"],
                         *[round(x, 8) for x in overlaps]])
    assert rows and len(tree.geometries)
    if ledger:
        with ledger.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["楼体序号", "分块", "质心经度", "质心纬度", "模型高度 m", "用途码",
                             "近景交叠 ㎡", "中景交叠 ㎡", "远景交叠 ㎡", "碰撞交叠 ㎡"])
            writer.writerows(sorted(rows))
    print(manifest["revision"], len(rows), "ground volumes,", len(tree.geometries), surface, "faces,",
          dict(zip(LEVELS, count.tolist())))
    if count.any():
        raise SystemExit("Street and building intersections found")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("--ledger", type=Path)
    cli.add_argument("--surface", choices=["drive", "shoulder", "service"], default="drive")
    args = cli.parse_args()
    audit(args.source, args.ledger, args.surface)
