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
    by_input = {key(row["rings"]): row for row in homes}
    villages = [read(ROOT / f"src/residential/{name}.json") for name in ("xiaodongshan", "andou")]
    villages.extend(read(ROOT / "src/residential/island-villages.json"))
    for village in villages:
        for correction in village["corrections"]:
            raw = key(correction["rings"])
            item = by_input.setdefault(raw, {"sample": village["sample"]})
            item.update(correction)
    homes = list(by_input.values())
    old_ground = {key(b["rings"]):b for b in before if not b.get("base")}
    new_ground = {key(b["rings"]):b for b in after if not b.get("base")}
    # city-layout applies ordinary field surveys after the residential pass.
    # A missing piece is valid only if its explicit, complete successor is present.
    def survey_index(rows):
        index = defaultdict(list)
        for row in rows:
            if row.get("ordinarySurvey") and row.get("id"):
                index[row["id"]].append(row)
        return index

    surveyed_before, surveyed = map(survey_index, (before, after))
    retirements = {}
    expected = {}
    for path in sorted((ROOT / "src/ordinary-surveys").glob("*.json")):
        survey = read(path)
        for building in survey["buildings"]:
            expected[building["id"]] = building
        for removal in survey["retire"]:
            if not removal.get("base") and not removal.get("keep") and removal.get("requires"):
                retirements[key(removal["rings"])] = removal["requires"]
    def successor(ident, index):
        assert len(index[ident]) == 1, ("missing or duplicate successor", ident)
        row, source = index[ident][0], expected[ident]
        assert row.get("base", 0) == source.get("base", 0) == 0, ident
        assert row["use"] == source["use"], ident
        assert key(row["rings"]) == key(source["rings"]), ident
        assert abs(row["height"] - source["height"]) < .001, ident
        return row

    successors, already_replaced = {}, {}
    drawn = Counter(key(b["rings"]) for b in after if not b.get("base"))
    old_shapes = [(r,shape(b["rings"])) for r,b in old_ground.items()]
    new_shapes = [(r,shape(b["rings"])) for r,b in new_ground.items()]
    old_index = STRtree([p for _,p in old_shapes])
    new_index = STRtree([p for _,p in new_shapes])
    models = read(args.authored)
    authored = [shape(b["rings"]) for b in models if b["height"] >= b["terrain"]+2.4]
    # The road survey comes after the housing profiles. Require the complete
    # new frontage and test its residential attributes below, just as before.
    trims = {key(old): parts
             for name in ("road", "neighbour", "alley")
             for _, old, use, parts in read(ROOT / f"src/island-{name}-reviews.json")
             if use == 1 and parts}
    # The final road pass can also move one wall of an already profiled
    # home. Only whole, ground-level replacements qualify here. The checks
    # below still require each individual piece, height, use and profile.
    for edit in read(ROOT / "src/island-passage-buildings.json"):
        if edit["use"] == 1 and not edit.get("rise") and edit.get("parts"):
            raw = key(edit["source"])
            assert raw not in trims
            trims[raw] = edit["parts"]
    # Vantor LG04, 2025-03-20. The former w403664738 footprint is parking.
    # Require this exact survey removal and verify the site is actually clear.
    parking, = [key(old) for case, old, use, parts in read(ROOT / "src/island-image-reviews.json")
                if case == 15 and use == 1 and not parts]
    parking_hits = 0
    # The north quay was rebuilt in the landmark layer (XM-038). Check
    # its exact retirements and their physical successors in that export.
    quay = read(ROOT / "src/ordinary-surveys/xm-038-shapowei.json")
    quay_retired = {key(row["rings"]) for row in quay["retire"]
                    if not row.get("keep") and not row.get("base")}
    quay_hits = set()
    # Three profiled towers now live in the landmark layer. Verify the exact
    # outline, OSM id and mapped height even if both ordinary exports omit it.
    towers = {key([b["ring"]]): b for b in read(ROOT / "src/island-renewal.json")
              if b["kind"] == "dijing"}
    tower_hits = Counter()
    authored_index = STRtree(authored)
    stats = defaultdict(Counter)
    contact = Counter({"beforeM2":0,"afterM2":0,"addedAuthoredM2":0})
    misses = []
    for item in homes:
        raw = key(item["rings"])
        if raw in towers:
            tower = towers[raw]
            assert drawn[raw] == 0, tower["id"]
            assert item["profile"]["source"] == f"w{tower['osm']}"
            assert item["height"] == tower["h"]
            hits = [b for b in models if key(b["rings"]) == raw]
            assert len(hits) == 1, tower["id"]
            assert abs(hits[0]["height"]-hits[0]["terrain"]-tower["h"]) < .05, tower["id"]
            tower_hits[tower["id"]] += 1
            continue
        # An exact neighbour edit can survive even with profiles turned off.
        # In that case the single reviewed footprint must be present in both
        # exports. Still check the height, use and profile on the final body.
        baseline_key = raw
        if raw not in old_ground and raw in trims and "replacement" not in item:
            part, = trims[raw]
            baseline_key = key(part)
            assert baseline_key in old_ground and baseline_key in new_ground
            assert old_ground[baseline_key]["use"] == 1
        baseline = old_ground.get(baseline_key)
        if not baseline:
            # These originals disappear even with profiles off. Both exports
            # must contain the exact survey replacement, never a silent miss.
            required = retirements.get(raw)
            assert required and raw not in new_ground, ("unexplained missing baseline", raw[0][0])
            for ident in required:
                successor(ident, surveyed_before)
                row = successor(ident, surveyed)
                assert drawn[key(row["rings"])] == 1, ident
            already_replaced[str(raw[0][0])] = required
            misses.append(item["rings"][0][0])
            continue
        group = stats[item.get("sample","wider-island")]
        group["inputs"] += 1
        if item.get("profile", {}).get("source") == "w403664738":
            assert [key(r) for r in item["replacement"]] == [parking]
            assert not drawn[raw] and not drawn[parking]
            lot = shape(parking).buffer(-.05)
            assert not len(new_index.query(lot, predicate="intersects"))
            assert not len(authored_index.query(lot, predicate="intersects"))
            parking_hits += 1
            group["clearedParking"] += 1
            continue
        if item.get("retire"):
            assert raw not in new_ground
            group["retired"] += 1
            continue
        output, replacements = [], {}
        for rings in item.get("replacement", [item["rings"]]):
            outline = key(rings)
            row = new_ground.get(outline)
            if item.get("sample") == "shapowei-north" and outline in quay_retired:
                assert not drawn[outline] and row is None and outline not in quay_hits
                previous = shape(rings)
                candidates = authored_index.query(previous, predicate="intersects")
                coverage = union_all([authored[i] for i in candidates]).intersection(previous)
                assert coverage.area > .4 * previous.area, ("missing quay houses", outline[0][0])
                quay_hits.add(outline)
                group["quayReplacements"] += 1
                continue
            required = retirements.get(outline, [])
            if required and all(surveyed.get(ident) for ident in required):
                # Some surveys keep the outline while replacing the old attributes.
                if row is not None:
                    assert drawn[outline] == 1 and row.get("id") in required, (
                        "retired profile is still drawn", outline[0][0])
                    group["surveyReusedOutlines"] += 1
                for ident in required:
                    replacement = successor(ident, surveyed)
                    assert drawn[key(replacement["rings"])] == 1, ident
                    replacements[ident] = replacement
                successors[str(outline[0][0])] = required
                group["surveyReplacements"] += 1
                continue
            if outline in trims:
                assert drawn[outline] == 0
                for piece in trims[outline]:
                    assert drawn[key(piece)] == 1 and new_ground[key(piece)]["use"] == 1
                    output.append(new_ground[key(piece)])
                group["frontageCorrections"] += 1
                continue
            assert row, ("missing profile without a verified successor", outline[0][0], required)
            output.append(row)
        # Verify all final footprints, including survey successors. Only the
        # remaining residential pieces retain the original profile metadata.
        final = output + list(replacements.values())
        assert final, raw[0][0]
        if item.get("replacement") or any(key(b["rings"]) != raw for b in final):
            group["outlineChanges"] += 1
            group["piecesDrawn"] += len(final)
            original = shape(baseline["rings"])
            corrected = union_all([shape(b["rings"]) for b in final])
            final_keys = {key(b["rings"]) for b in final}
            contact["beforeM2"] += sum(original.intersection(old_shapes[i][1]).area
                for i in old_index.query(original) if old_shapes[i][0]!=baseline_key)
            contact["afterM2"] += sum(corrected.intersection(new_shapes[i][1]).area
                for i in new_index.query(corrected) if new_shapes[i][0] not in final_keys)
            expansion = difference(corrected,original,grid_size=.02)
            current = union_all([authored[i] for i in authored_index.query(expansion)])
            overlap = intersection(current,expansion,grid_size=.02).area
            assert overlap < .05,(raw[0][0],overlap)
            contact["addedAuthoredM2"] += overlap
        if not output:
            continue
        if "roofTones" in item:
            assert all(row["use"] == baseline["use"] for row in output), raw[0][0]
            if "height" not in item:
                assert all(row["height"] == baseline["height"] for row in output), raw[0][0]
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
    assert len(quay_hits) == 16
    assert parking_hits == 1
    assert tower_hits == Counter(t["id"] for t in towers.values())
    report = {"landmarkReplacements":tower_hits,"byScope":stats, "surveySuccessors":successors,"unappliedSourceRecords":misses,
              "replacedInBothExports":already_replaced,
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
