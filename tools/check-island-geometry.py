# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3","numpy","pillow"]
# ///
"""Independently read the final XMC1, measure footprint conflicts and output the audit."""

import argparse
import json
import subprocess
import hashlib
import runpy
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Polygon, LineString

root = Path(__file__).resolve().parents[1]
geo = root / "public/geo"
review = root / "tools/data/island-footprints"
load = lambda p: json.loads(p.read_text())
read_city = runpy.run_path(str(root / "tools/prepare-district-buildings.py"))[
    "read_city"
]
old = list(read_city(geo / "city-layout.bin"))
extra = list(read_city(geo / "island-footprints.bin"))
records = load(review / "records.json")
assert len(records) == len(extra) == len(set(row[0] for row in records))
islands = [
    Polygon(r)
    for name, r in load(geo / "islands.json").items()
    if name in ("xiamen", "gulangyu")
]


def identity(p):
    return tuple(tuple(r.coords) for r in [p.exterior, *p.interiors])


retired = {
    identity(Polygon(r[0], r[1:]))
    for r in load(root / "src/island-footprint-upgrades.json")
}
removed = [b for b in old if identity(b.poly) in retired and not b.base]
assert len(removed) == len(retired)
fronts = [
    b
    for b in old
    if b.flags & 132 == 128
    and any(p.covers(b.poly.representative_point()) for p in islands)
]
base = [
    b.poly.buffer(0)
    for b in old
    if b.flags & 132 != 128 and identity(b.poly) not in retired
]
roads = []
for klass, flags, _, *flat in load(geo / "urban-streets.json")["roads"]:
    if not flags & 2 and len(flat) >= 4:
        roads.append(
            LineString(zip(flat[::2], flat[1::2])).buffer(
                [0.8, 1.8, 2.7, 3.85, 5.25, 6.8, 9][klass + 1]
            )
        )
for way in load(root / "src/island-road-survey.json")["ways"]:
    if not way["flags"] & 2:
        roads.append(LineString(way["points"]).buffer(way["width"] / 2 + 0.5))
water = []
for w in load(geo / "inland-water.json")["water"]:
    rings = [list(zip(r[::2], r[1::2])) for r in w["rings"]]
    water.append(Polygon(rings[0], rings[1:]).buffer(0))


def conflicts(polys, others):
    tree = STRtree(others)
    hits = 0
    for p in polys:
        if any(p.intersection(others[i]).area > 0.01 for i in tree.query(p)):
            hits += 1
    return hits


polys = [b.poly for b in extra]
front = [b.poly for b in fronts]
assert all(p.is_valid and any(s.covers(p) for s in islands) for p in polys)
holes = [Polygon(r) for p in base if p.geom_type == "Polygon" for r in p.interiors]
adj = STRtree(polys)
overlaps = sum(
    p.intersection(polys[j]).area > 0.01
    for i, p in enumerate(polys)
    for j in adj.query(p)
    if j > i
)
report = dict(
    legacyIdentitiesRetired=len(retired),
    supplement=len(extra),
    supplementHoles=sum(len(p.interiors) for p in polys),
    supplementalPairsOverlap=overlaps,
)
for key, layer in [
    ("oldBody", base),
    ("streetSurface", roads),
    ("inlandWater", water),
    ("oldInnerCourt", holes),
]:
    report[key] = dict(
        frontagesBefore=conflicts(front, layer), supplementAfter=conflicts(polys, layer)
    )
    assert report[key]["supplementAfter"] == 0, key
parser = argparse.ArgumentParser()
parser.add_argument(
    "--service-bodies",
    type=Path,
    help="Geometry from check-island-footprints.mjs --service-bodies=PATH",
)
args = parser.parse_args()
service_sites = load(root / "src/public-service-sites.json")
service_report = {}
runtime = load(args.service_bodies) if args.service_bodies else None
if runtime is not None and service_sites:
    runtime_polys = [Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in runtime]
    runtime_tree = STRtree(runtime_polys)
assert len({site["id"] for site in service_sites}) == len(service_sites)
for site in service_sites:
    claims = [*site["buildings"], *site.get("reserved", [])]
    areas = [Polygon(item["rings"][0], item["rings"][1:]) for item in claims]
    assert all(p.is_valid and not p.is_empty for p in areas), site["id"]
    row = {
        "claimedPolygons": len(areas),
        "supplementConflicts": conflicts(polys, areas),
    }
    assert row["supplementConflicts"] == 0, (site["id"], row)
    if runtime is not None:
        overlaps_by_body = []
        for item, p in zip(claims, areas):
            for i in runtime_tree.query(p):
                b = runtime[i]
                if round(b.get("base", 0) * 10) != round(item.get("base", 0) * 10):
                    continue
                contact = p.intersection(runtime_polys[i]).area
                if contact > 0.01:
                    overlaps_by_body.append(
                        dict(
                            rings=b["rings"],
                            base=b["base"],
                            overlapM2=round(contact, 3),
                        )
                    )
        assert not overlaps_by_body, (site["id"], overlaps_by_body[:3])
        row["renderedConflicts"] = len(overlaps_by_body)
    service_report[site["id"]] = row
report["publicServiceSites"] = service_report
owners = json.loads(
    subprocess.check_output(
        ["node", "tools/island-footprint-reservations.mjs", "--building-rings"],
        cwd=root,
        text=True,
    )
)
owned = [Polygon(r).buffer(0) for r in owners]
owner_contact = conflicts(polys, owned)
assert owner_contact == 0
report["eastOfficeAndVenue"] = {
    "authoredRings": len(owned),
    "supplementConflicts": owner_contact,
    "sharedGeometrySHA256": hashlib.sha256(
        json.dumps(owners, separators=(",", ":")).encode()
    ).hexdigest(),
}
for trim in load(root / "src/east-district-trims.json"):
    ring = Polygon(trim["rings"][0])
    remaining = [Polygon(r[0], r[1:]) for r in trim["keep"]]
    assert conflicts(remaining, owned) == 0
    assert conflicts([ring], polys) == 0
    report.setdefault("trimmedNeighbours", []).append(
        dict(
            originalArea=ring.area,
            retainedArea=round(sum(p.area for p in remaining), 3),
            newFootprintConflicts=0,
        )
    )
assert not overlaps
lanes = load(root / "src/gulangyu-lane-houses.json")
for s in lanes:
    after = [Polygon(b["ring"]) for b in s["buildings"]]
    oldplans = [Polygon(b["original"]) for b in s["buildings"]]
    path = LineString(s["path"])
    info = dict(
        osmWay=s["streetWay"],
        count=len(after),
        mapIoUBefore=[
            round(a.intersection(b).area / a.union(b).area, 4)
            for a, b in zip(oldplans, after)
        ],
        mapIoUAfter=1.0,
        nearestMappedWallM=round(min(path.distance(p) for p in after), 3),
        overlappingAfter=sum(
            p.intersection(q).area > 0.01
            for i, p in enumerate(after)
            for q in after[:i]
        ),
    )
    assert not info["overlappingAfter"]
    report[s["id"]] = info
print(json.dumps(report, ensure_ascii=False, indent=2))
