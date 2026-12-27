# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=2", "shapely>=2.1,<3"]
# ///
"""Check the terminal slot survey against shipped buildings and service roads."""
import gzip
import json
import math
import subprocess
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_bytes())


def rect(x, z, w, d, c, s):
    return sh.Polygon([(x+c*u-s*v, z+s*u+c*v) for u, v in
                       [(-w/2,-d/2), (w/2,-d/2), (w/2,d/2), (-w/2,d/2)]])


def yards():
    # Use the JS axes, including the shared corners. Storage follows a
    # straight rail, not the slightly skewed bisector of the apron slab.
    script = """
    import {portSections, bayQuays} from './src/dongdu-port-layout.js';
    console.log(JSON.stringify([...portSections,...bayQuays]));
    """
    sections = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT))
    plans = read("src/coast/terminal-plan.json")
    assert len(plans) == len(sections) == 7
    counts = Counter()
    footprints = []

    for section, plan in zip(sections, plans):
        x, z = section["start"]
        c, s = section["dx"], section["dz"]

        def put(kind, u, r, w, d):
            assert 0 < u-w/2 < u+w/2 < section["length"] and r>d/2
            counts[kind] += 1
            footprints.append(rect(x+c*u-s*r, z+s*u+c*r, w, d, c, s))

        for k, pitch, w, d, limit in [
                ("rows", 12.9, 12.2, 7.35, 4), ("cars", 3.15, 2, 4.65, 8),
                ("stone", 11, 10, 6.5, 4)]:
            for start, r, slots in plan.get(k, []):
                assert slots and all(0 <= int(n) <= limit for n in slots)
                for i, n in enumerate(slots):
                    if n != '0':
                        put(k, start+pitch*i, r, w, d)
        for k in ["halls", "heaps"]:
            for u, r, w, d, finish in plan.get(k, []):
                put(k, u, r, w, d)
        for u, r in plan.get("gantries", []):
            for offset in [-10.7, 10.7]:
                put("gantry rails", u, r+offset, 13, 1.6)
        for u, r in plan["lights"]:
            put("lamp posts", u, r, .82, .82)
        for i, u in enumerate(plan.get("tractors", [])):
            put("tractors", u, 21 if i%2 else 11, 16.4, 2.63)
        cranes = section["cranes"]
        assert all(a+23 < b for a, b in zip(cranes, cranes[1:]))
        if section["type"] == "container":
            for u in cranes:
                for v in [4, 28]:
                    for offset in [-8.6, 8.6]:
                        put("crane feet", u+offset, v, 6.5, 2.6)
        else:
            for u in cranes:
                for v in [6, 17]:
                    for offset in [-4, 4]:
                        put("grab feet", u+offset, v, 2.4, 4.5)
    print("Plan", dict(counts))
    assert counts["crane feet"] == 220 and counts["grab feet"] == 52
    assert counts["lamp posts"] == 47 and counts["stone"] == 541
    assert counts["heaps"] == 19 and counts["halls"] == 7
    assert counts["rows"] == 3003 and counts["gantry rails"] == 94
    assert counts["cars"] == 1636 and counts["tractors"] == 45
    return np.asarray(footprints)


def legacy():
    result = []
    for x, z, degrees, n, color in read("src/coast/bay-yards.json")["stacks"]:
        angle = math.radians(degrees)
        result.append(rect(x/10, z/10, 12.2, 7.35, math.cos(angle), math.sin(angle)))
    assert len(result) == 2690
    return result


def city():
    areas = [sh.box(-5400, -7600, -2700, -2100), sh.box(-12500, 210, -8200, 4460)]
    buildings = []
    for tile in read("public/geo/city-blocks/manifest.json")["tiles"]:
        if not any(sh.box(*tile["bounds"]).intersects(a) for a in areas):
            continue
        path = ROOT / ("public" + tile["collision"]["url"])
        for record in json.loads(gzip.decompress(path.read_bytes()))["records"]:
            outline, *holes = record["rings"]
            polygon = sh.Polygon(outline, holes)
            buildings.append(polygon if polygon.is_valid else polygon.buffer(0))
    assert buildings
    return buildings


def clear(first, second, label, same=False):
    left, right = np.asarray(first), np.asarray(second)
    i, j = sh.STRtree(left).query(right, predicate="intersects")
    if same:
        i, j = i[i<j], j[i<j]
    area = sh.area(sh.intersection(left[i], right[j]))
    if np.any(area > .01):
        k = np.argmax(area)
        raise AssertionError((label, len(area[area>.01]), area[k],
                              left[i[k]].centroid.wkt, right[j[k]].centroid.wkt))


def main():
    lots = yards()
    sites = read("src/free-trade-survey.json").values()
    land = [sh.Polygon(b["ring"]) for s in sites for b in s["buildings"]]
    roads = [sh.LineString(r["points"]).buffer(r["width"]/2, cap_style="flat", join_style="mitre")
             for s in sites for r in s["roads"]]
    assert len(land) == 50 and len(roads) == 20 and sh.is_valid(land).all()
    clear(lots, lots, "yard overlap", True)
    original = legacy()
    clear(lots, original, "original Haicang stacks")
    clear(land, original, "warehouses and original stacks")
    clear(roads, original, "service lanes and original stacks")
    clear(lots, [sh.box(-8617.5,3470,-8497.5,3668)], "sports field")
    clear(land, land, "warehouse overlap", True)
    clear(land, lots, "warehouses and cargo")
    # One dedicated footprint is now the open frame over the north gate.
    # Check its piers and the long inspection canopy on the rendered meshes.
    closed = [sh.Polygon(b["ring"]) for s in sites for b in s["buildings"] if b["kind"] != "portal"]
    assert len(closed) == 49
    clear(roads, closed, "service lanes and warehouses")
    clear(roads, lots, "service lanes and cargo")
    buildings = city()
    roof = sh.Polygon(read("src/free-trade-survey.json")["xiangyu"]["inspectionRoof"])
    clear([roof], buildings + land, "Xiangyu gate must replace the closed building")
    clear(buildings, land, "ordinary buildings and warehouses")
    clear(buildings, lots, "buildings and cargo")
    clear(buildings, roads, "buildings and lanes")
    print("Clear of", len(buildings), "city footprints,", len(land), "FTZ structures,",
          len(roads), "internal roads and", len(original), "existing stacks")


if __name__ == "__main__":
    main()
