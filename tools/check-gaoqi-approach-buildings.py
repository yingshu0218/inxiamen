# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Compare the ordinary-city bodies and collision records around the default 05 approach."""

import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

from shapely import STRtree, union_all
from shapely.geometry import LineString, Point, Polygon, box

ROOT=Path(__file__).resolve().parents[1]
read=lambda path:json.loads(path.read_text())
WINDOWS={
    "xinghu":(-3050,-5030,-2210,-4360),
    "dianqian":(-2450,-5650,-1430,-4970),
    "final-road":(-1540,-6080,-1020,-5610),
    "left-shore-port":(-3290,-6636,-2200,-5900),
}


def polygon(rings):
    return Polygon(rings[0],rings[1:]).buffer(0)


def ring_key(rings):
    return tuple(tuple(tuple(p) for p in ring) for ring in rings)


def numbers(rows,range_box):
    shapes=[b for b in rows if range_box.covers(Point(b["x"],b["z"]))]
    outlines=[polygon(b["rings"]) for b in shapes]
    tree=STRtree(outlines)
    overlap=0
    pairs=0
    for i,p in enumerate(outlines):
        for j in tree.query(p,predicate="intersects"):
            if i>=j or (shapes[i].get("base") or 0)!=(shapes[j].get("base") or 0):
                continue
            area=p.intersection(outlines[j]).area
            if area>.05:
                overlap+=area
                pairs+=1
    return {
        "bodies":len(shapes), "heightSources":dict(Counter(str(b.get("heightSource")) for b in shapes)),
        "surveyedBodies":sum(bool(b.get("approachSurvey")) for b in shapes),
        "roadEstimateBodies":sum(bool(b.get("streetFrontage")) for b in shapes),
        "redTileBodies":sum(b.get("roofTone")==1 for b in shapes),
        "sameBaseContactM2":round(overlap,3),"pairs":pairs,
    }


def lane_metrics(rows, lanes):
    bounds = box(*lanes["coverage"])
    outlines = [polygon(row["rings"]) for row in rows]
    candidates = [shape for shape in outlines if shape.intersects(bounds)]
    tree = STRtree(candidates)
    result = {}
    for lane in lanes["lanes"]:
        line = LineString(lane["worldLine"])
        strip = line.buffer(lane["halfWidthM"], cap_style="flat")
        roofs = union_all([candidates[i].intersection(strip) for i in tree.query(strip)])
        result[lane["id"]] = {
            "roofInLaneM2": round(roofs.area, 3),
            "blockedCenterM": round(roofs.intersection(line).length, 3),
        }
    return result


def audit_blocks(manifest_path, before, after, expected, survey):
    manifest = read(manifest_path)
    retire = {row["record"]: ring_key(row["rings"]) for row in survey["retire"]
              if row["origin"] == "old" and row["record"] in (3146, 4899)}
    assert set(retire) == {3146, 4899}
    proof = read(ROOT/"tools/data/regression/right-window-roof-4899.json")
    replacements = {row["id"]: ring_key(row["rings"]) for row in proof["buildings"]}
    assert len(replacements) == 4 and all(ring_key(expected[id]["rings"]) == ring
                                          for id, ring in replacements.items())
    for rows in (before, after):
        old = rows is before
        found = {ring_key(row["rings"]) for row in rows}
        assert all((ring in found) == old for ring in retire.values())

    lanes = read(ROOT/"src/gaoqi-approach-legacy-lanes.json")
    survey_rings = {ring_key(row["rings"]) for row in expected.values()}
    levels = {}
    for level in ("near", "mid", "far", "collision"):
        rows = []
        for tile in manifest["tiles"]:
            path = ROOT/"public"/tile[level]["url"].lstrip("/")
            with gzip.open(path, "rt") as asset:
                rows.extend(json.load(asset)["records"])
        shapes = {ring_key(row["rings"]) for row in rows}
        assert survey_rings <= shapes, level
        assert not (set(retire.values()) & shapes), level
        levels[level] = lane_metrics(rows, lanes)
    after_lanes = lane_metrics(after, lanes)
    for measurements in (after_lanes, *levels.values()):
        assert all(metric["roofInLaneM2"] == 0 and metric["blockedCenterM"] == 0
                   for metric in measurements.values()), measurements
    return {
        "revision": manifest["revision"],
        "retiredInAllLevels": {record: len(ring[0]) for record, ring in retire.items()},
        "allLevelsSurveyedBodies": len(expected),
        "roof4899Replacements": list(replacements),
        "surveyLaneSource": {"originalCapture": lanes["originalCapture"], "coverageXZ": lanes["coverage"]},
        "lanesBefore": lane_metrics(before, lanes),
        "lanesAfter": after_lanes,
        "lanesByBlockLevel": levels,
    }


def audit(args):
    if args.block_manifest:
        digest = hashlib.sha256(args.after.read_bytes()).hexdigest()
        assert digest == read(args.block_manifest)["sourceSHA256"], "City export differs from baked blocks"
    survey=read(ROOT/"src/gaoqi-approach-survey.json")
    before=[row["volume"] for row in read(args.before)["bodies"]]
    built=read(args.after)["bodies"]
    after=[row["volume"] for row in built]
    volumes={row["volume"]["id"]:row for row in built if row["volume"].get("approachSurvey")}
    expected={row["id"]:row for row in survey["buildings"]}
    assert set(volumes)==set(expected),(len(volumes),len(expected))
    for ident,row in volumes.items():
        source=expected[ident]
        assert row["volume"]["rings"]==source["rings"] and row["volume"]["height"]==source["height"]
        assert len(row["collisions"])==1 and row["collisions"][0]["rings"]==source["rings"],ident

    old_key={ring_key(b["rings"]) for b in before if not b.get("base")}
    new_key={ring_key(b["rings"]) for b in after if not b.get("base")}
    declared={ring_key(row["rings"]) for row in survey["retire"]}
    retired=declared & old_key
    # Some surveyed rows preserve a footprint and correct its height or use.
    exact_reused={ring_key(b["rings"]) for b in expected.values()}
    assert not ((retired & new_key)-exact_reused)
    sections={}
    for group,coords in WINDOWS.items():
        window=box(*coords)
        sections[group]={"worldBounds":coords,"before":numbers(before,window),"after":numbers(after,window)}
    assert all(not stage["roadEstimateBodies"] for region in sections.values() for stage in (region["after"],))
    report={
        "surveyedRenderedAndCollidable":len(volumes),
        "retireSourceRecords":len(survey["retire"]),
        "retiredMatchedVisibleNormal":len(retired),
        "actualFootprintsWithdrawn":len(retired-new_key),
        "sourceFootprintsRetainedWithNewAttributes":len(retired & exact_reused),
        "surveyedUse":dict(Counter(str(b["use"]) for b in expected.values())),
        "byGroup":dict(Counter(b["group"] for b in expected.values())),
        "sections":sections,
    }
    if args.block_manifest:
        report["sourceSHA256"] = digest
        report["blocks"] = audit_blocks(args.block_manifest, before, after, expected, survey)
    print(json.dumps(report,ensure_ascii=False,indent=2))


cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument("before",type=Path)
cli.add_argument("after",type=Path)
cli.add_argument("--block-manifest",type=Path)
if __name__=="__main__":
    audit(cli.parse_args())
