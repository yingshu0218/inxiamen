# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Audit the surveyed increments against normal city, near, mid, far and collision."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from math import floor
from pathlib import Path

from shapely import STRtree, union_all
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def load(path):
    return json.loads(path.read_bytes())


def outline(rings):
    def orient(ring):
        # Match the startup packet's Math.round(n * 1000), including half-millimetre ties.
        points = [tuple(floor(n * 1000 + .5) / 1000 for n in point) for point in ring]
        start = points.index(min(points))
        line = points[start:] + points[:start]
        return tuple(min(line, line[:1] + line[:0:-1]))
    return orient(rings[0]), *sorted(map(orient, rings[1:]))


def body_key(row):
    return row.get("base", 0), outline(row["rings"])


def geometry(row):
    return Polygon(row["rings"][0], row["rings"][1:]).buffer(0)


def bootstrap(path, public=PUBLIC):
    manifest = load(path)
    data = (public / manifest["url"].lstrip("/")).read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    assert manifest["url"].endswith(f'{manifest["revision"]}-{sha[:12]}.gz')
    stream = iter(gzip.decompress(data))

    def varint():
        value = 0
        for shift in range(0, 35, 7):
            chunk = next(stream)
            value |= (chunk & 127) << shift
            if chunk < 128:
                return value
        raise ValueError("Invalid bootstrap varint")

    def signed():
        value = varint()
        return (value >> 1) ^ -(value & 1)

    assert (varint(), varint()) == (manifest["version"], len(manifest["tiles"]))
    levels = {"initialCollision": [], "initialFar": []}
    for tile in manifest["tiles"]:
        rings = []
        for _ in range(varint()):
            tag = varint()
            step = 500 if tag & 1 else 1
            x, z = [n * manifest["cellMeters"] * 1000 for n in tile["grid"]]
            ring = []
            for _ in range(tag >> 1):
                x += signed() * step
                z += signed() * step
                ring.append((x / 1000, z / 1000))
            rings.append(ring)

        def references():
            return [rings[varint()] for _ in range(varint())]

        for _ in range(varint()):
            levels["initialCollision"].append({"rings": references(), "top": signed() / 10000})
        for _ in range(varint()):
            levels["initialFar"].append({"rings": references(), "bottom": signed() / 100, "top": signed() / 100})
            varint()
            varint()
    assert next(stream, None) is None
    return manifest["revision"], sha, levels


def road_metrics(rows, lines):
    shapes = [geometry(row) for row in rows if row.get("base", 0) == 0]
    tree = STRtree(shapes)
    out = {}
    for name, line in lines.items():
        strip = line.buffer(3, cap_style="flat")
        contact = union_all([shapes[i].intersection(strip) for i in tree.query(strip)])
        out[name] = {"centreBlockedM": round(contact.intersection(line).length, 3),
                     "areaInSixMeterStripM2": round(contact.area, 3)}
    return out


def occupied_overlaps(rows):
    shapes = [geometry(row) for row in rows]
    tree = STRtree(shapes)
    overlaps = []
    for i, row in enumerate(rows):
        if not (row.get("ordinarySurvey") and row.get("id")):
            continue
        datum = row.get("datum", row["ground"][1])
        for j in tree.query(shapes[i], predicate="intersects"):
            peer = rows[j]
            if i == j or (j < i and peer.get("ordinarySurvey") and peer.get("id")):
                continue
            peer_datum = peer.get("datum", peer["ground"][1])
            bottom = max(datum + row.get("base", 0), peer_datum + peer.get("base", 0))
            top = min(datum + row["height"], peer_datum + peer["height"])
            if top - bottom <= .03:
                continue
            area = shapes[i].intersection(shapes[j]).area
            if area > .08:
                overlaps.append({"id": row["id"], "otherId": peer.get("id"),
                                 "otherXZ": [round(peer[k], 3) for k in ("x", "z")],
                                 "areaM2": round(area, 3)})
    return sorted(overlaps, key=lambda row: -row["areaM2"])


def audit(args):
    before = [r["volume"] for r in load(args.before)["bodies"]]
    built = load(args.after)["bodies"]
    after = [r["volume"] for r in built]
    before_keys = {body_key(row) for row in before}
    after_keys = Counter(body_key(row) for row in after)
    assert max(after_keys.values()) == 1, "Doubled building footprint at the same base"
    by_id = {row["volume"]["id"]: row for row in built
             if row["volume"].get("ordinarySurvey") and row["volume"].get("id")}
    retirement_keys, survey_shapes, retained_shapes = set(), set(), set()
    sources = {}
    for f in sorted(args.sources.glob("*.json")):
        source = load(f)
        expected, prior = source["buildings"], source["retire"]
        for row in expected:
            v = by_id[row["id"]]
            assert body_key(v["volume"]) == body_key(row)
            assert geometry(row).is_valid
            assert abs(v["volume"]["height"] - row["height"]) < .001
            assert v["volume"].get("roof") == row.get("roof")
            if row.get("terrace") and row.get("roofCore"):
                # Set-back lift core, parapet with an open centre, then deck.
                core, rim, deck = v["collisions"]
                assert outline(core["rings"]) == outline([row["roofCore"]])
                assert outline(rim["rings"]) == outline([row["rings"][0],row["terrace"]])
                assert outline(deck["rings"]) == outline(row["rings"])
                assert deck["height"] < rim["height"] < core["height"]
                assert abs(core["height"]-v["volume"]["ground"][1]-row["height"]) < .001
                assert Polygon(row["terrace"]).contains(Polygon(row["roofCore"]))
            else:
                assert len(v["collisions"]) == 1 and outline(v["collisions"][0]["rings"]) == outline(row["rings"])
        new_keys = {body_key(row) for row in expected}
        survey_shapes.update(key[1] for key in new_keys)
        retired = {body_key(row) for row in prior}
        keep = {(row.get("base", 0), outline(rings)) for row in prior for rings in row.get("keep", [])}
        assert retired <= before_keys, f"Unmatched retirements in {f.name}"
        assert not ((retired - new_keys) & after_keys.keys()), f"Retirement still drawn in {f.name}"
        assert keep <= after_keys.keys(), f"Clipped pieces missing from {f.name}"
        retirement_keys.update((retired - new_keys) - keep)
        retained_shapes.update(key[1] for key in keep)
        sources[f.stem] = {"district": source["district"], "label": source["label"],
                           "surveyed": len(expected), "priorRecords": len(prior),
                           "actuallyRetiredOutlines": len(retired - new_keys),
                           "retainedClippedPieces": len(keep),
                           "siteHeightSources": dict(Counter(r.get("heightSource", 0) for r in expected)),
                           "courtyardHoles": sum(len(r["rings"])-1 for r in expected)}

    cut = load(ROOT / "tools/data/regression/corridors-baseline.json")["lines"]
    lines = {"fanghu-east": LineString(cut["106281052"]["points"])}
    stats = {"sources": sources, "ordinaryBefore": len(before), "ordinaryAfter": len(after),
             "ordinaryMeasuredBodies": sum(s["surveyed"] for s in sources.values()), "sameBaseExactDuplicates": 0,
             "roadsBefore": road_metrics(before, lines), "roadsAfter": road_metrics(after, lines),
             "surveyOverlapAbovePoint08M2": occupied_overlaps(after)}
    assert stats["roadsAfter"]["fanghu-east"]["centreBlockedM"] == 0
    if args.baked:
        manifest = load(PUBLIC / "geo/city-blocks/manifest.json")
        streamed, sha, levels = bootstrap(PUBLIC / "geo/city-stream/manifest.json")
        assert manifest["revision"] == streamed
        for tier in ("near", "mid", "far", "collision"):
            levels[tier] = []
            for tile in manifest["tiles"]:
                with gzip.open(PUBLIC / tile[tier]["url"].lstrip("/"), "rt") as file:
                    levels[tier].extend(json.load(file)["records"])
        audited = {}
        for tier, rows in levels.items():
            rings = {outline(row["rings"]) for row in rows}
            assert (survey_shapes | retained_shapes) <= rings, tier
            unexpected = {key[1] for key in retirement_keys} & (rings-survey_shapes)
            assert not unexpected, (tier, unexpected)
            audited[tier] = {"records": len(rows), "surveyedRings": len(survey_shapes),
                             "clippedRings": len(retained_shapes), "roads": road_metrics(rows, lines)}
            assert audited[tier]["roads"]["fanghu-east"]["centreBlockedM"] == 0
        startup = {tier: {outline(row["rings"]):row for row in levels[tier]}
                   for tier in ("initialFar", "initialCollision")}
        datums = {}
        for row in after:
            if not row.get("ordinarySurvey") or "datum" not in row:
                continue
            shape = outline(row["rings"])
            emitted_floor = startup["initialFar"][shape]["bottom"]
            emitted_top = startup["initialFar"][shape]["top"]
            collider_top = startup["initialCollision"][shape]["top"]
            top = row["datum"] + row["height"]
            base = row.get("base", 0)
            if base:
                assert abs(emitted_floor - row["datum"] - base) <= .0051
            assert abs(emitted_top - top) <= .0051
            assert abs(collider_top - top) <= .000051
            datums[row["id"]] = {"datum": row["datum"], "bottom": emitted_floor,
                                  "top": emitted_top, "collisionTop": collider_top}
        stats["sharedDatums"] = datums
        stats.update(revision=streamed, startupSHA256=sha, tiers=audited)
    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--sources", type=Path, default=ROOT / "src/ordinary-surveys")
    parser.add_argument("--baked", action="store_true")
    audit(parser.parse_args())
