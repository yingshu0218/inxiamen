# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Compare matched ground footprints from the real city mesh before and after profiles."""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

from shapely import STRtree, difference, intersection, union_all
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
read = lambda path: json.loads(path.read_text())
key = lambda rings: tuple(tuple(tuple(p) for p in r) for r in rings)
shape = lambda rings: Polygon(rings[0], rings[1:]).buffer(0)


def audit(args):
    before, after = [read(p) for p in (args.before,args.after)]
    homes = read(ROOT / "src/residential/island-profiles.json")
    samples = read(ROOT / "src/residential/island-profile-sources.json")
    old_ground = {key(b["rings"]):b for b in before if not b.get("base")}
    new_ground = {key(b["rings"]):b for b in after if not b.get("base")}
    old_shapes = [(r,shape(b["rings"])) for r,b in old_ground.items()]
    new_shapes = [(r,shape(b["rings"])) for r,b in new_ground.items()]
    old_index = STRtree([p for _,p in old_shapes])
    new_index = STRtree([p for _,p in new_shapes])
    authored = [shape(b["rings"]) for b in read(args.authored) if b["height"] >= b["terrain"]+2.4]
    authored_index = STRtree(authored)
    stats = defaultdict(Counter)
    contact = Counter({"beforeM2":0,"afterM2":0,"addedAuthoredM2":0})
    misses = []
    for item in homes:
        raw = key(item["rings"])
        baseline = old_ground.get(raw)
        if not baseline:
            misses.append(item["rings"][0][0])
            continue
        group = stats[item.get("sample","wider-island")]
        group["inputs"] += 1
        if item.get("retire"):
            assert raw not in new_ground
            group["retired"] += 1
            continue
        output = [new_ground.get(key(r)) for r in item.get("replacement",[item["rings"]])]
        assert all(output),(item["rings"][0][0],len(output))
        if item.get("replacement"):
            group["outlineChanges"] += 1
            group["piecesDrawn"] += len(output)
            original = shape(baseline["rings"])
            corrected = union_all([shape(b["rings"]) for b in output])
            final_keys = {key(b["rings"]) for b in output}
            contact["beforeM2"] += sum(original.intersection(old_shapes[i][1]).area
                for i in old_index.query(original) if old_shapes[i][0]!=raw)
            contact["afterM2"] += sum(corrected.intersection(new_shapes[i][1]).area
                for i in new_index.query(corrected) if new_shapes[i][0] not in final_keys)
            expansion = difference(corrected,original,grid_size=.02)
            current = union_all([authored[i] for i in authored_index.query(expansion)])
            overlap = intersection(current,expansion,grid_size=.02).area
            assert overlap < .05,(raw[0][0],overlap)
            contact["addedAuthoredM2"] += overlap
        if item.get("height") is not None:
            assert all(abs(b["height"]-item["height"]) < .001 for b in output), raw[0][0]
            if abs(item["height"]-baseline["height"])>=.05:
                group["heightChanges"] += 1
        if all(key(b["rings"])==raw and abs(b["height"]-baseline["height"])<.05 for b in output):
            group["profileOnly"] += 1
        profile = item.get("profile")
        if profile:
            assert all(b.get("residentialProfile")==profile and b.get("use")==1 for b in output),raw[0][0]
            group["type:"+profile["type"]] += 1
            group[profile["heightEvidence"]] += 1
            group["sourceFloorCount"] += profile["floorCount"] is not None

    lanes = next(s["lanes"] for s in samples if s["id"]=="xiaodongshan")
    lines = [LineString(r["line"]) for r in lanes]
    corridor = union_all([line.buffer(r["halfWidth"],cap_style="flat") for line,r in zip(lines,lanes)])
    detection = {}
    for label,places in [("before",before),("after",after)]:
        polygons = [shape(b["rings"]) for b in places if not b.get("base")]
        idx = STRtree(polygons)
        candidates = [polygons[i] for i in idx.query(corridor,predicate="intersects")]
        occupancy = union_all(candidates).intersection(corridor).area
        occupied_line = union_all(candidates).intersection(union_all(lines)).length
        detection[label] = {
            "corridorOccupiedM2":round(occupancy,3),
            "centrelineOccupiedM":round(occupied_line,3),
            "contributingBodies":sum(p.intersection(corridor).area>.05 for p in candidates),
        }
    assert detection["after"]["corridorOccupiedM2"] < 1, detection
    assert detection["after"]["centrelineOccupiedM"] < .1, detection
    report = {"byScope":stats,"unappliedSourceRecords":misses,
              "totalInputs":sum(g["inputs"] for g in stats.values()),
              "totalOutlineChanges":sum(g["outlineChanges"] for g in stats.values()),
              "totalHeightChanges":sum(g["heightChanges"] for g in stats.values()),
              "xiaodongshan":detection,
              "roofContactPairSum":{k:round(v,3) for k,v in contact.items()}}
    print(json.dumps(report,ensure_ascii=False,indent=2))


cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument("before",type=Path)
cli.add_argument("after",type=Path)
cli.add_argument("--authored",type=Path,required=True)
if __name__=="__main__":
    audit(cli.parse_args())
