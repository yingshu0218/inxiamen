# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3","numpy","pillow","rasterio","pyproj"]
# ///
"""Bake whole features into a supplemental XMC1 from OSM XML and Overture GeoJSON.

Use the API map grid described by prepare-island-road-network.py and the additional
Gulangyu map window. Satellite context uses the Nov 10 50RPN L2A SCL GeoTIFF.
Run from the repository root. See the main project README.
"""

import argparse
from collections import Counter, defaultdict
import json
import re
import runpy
from pathlib import Path
from statistics import median
import struct
import subprocess
import xml.etree.ElementTree as ET

import rasterio
from rasterio.windows import Window, from_bounds
from rasterio.warp import transform_bounds
from pyproj import Transformer
from shapely import (
    STRtree,
    affinity,
    get_parts,
    polygonize_full,
    set_precision,
    union_all,
)
from shapely.geometry import LineString, Point, Polygon, box, shape

root = Path(__file__).resolve().parents[1]
geo = root / "public/geo"
review = root / "tools/data/island-footprints"
read = lambda path: json.loads(path.read_text())
codec = runpy.run_path(str(root / "tools/prepare-district-buildings.py"))


def write_bytes(path, data):
    # Each reload sees a complete file, including when Vite watches this checkout.
    from tempfile import NamedTemporaryFile

    with NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        stream.write(data)
        pending = Path(stream.name)
    pending.chmod(0o644)
    pending.replace(path)


def write_text(path, text):
    write_bytes(path, text.encode("utf-8"))


def osm_sources(files, tracked, track_tags=None):
    nodes, ways, rels = {}, {}, {}
    node_versions = {}
    for file in files:
        tree = ET.parse(file)
        for n in tree.findall("node"):
            ref = n.get("id")
            version = int(n.get("version"))
            if version < node_versions.get(ref, 0):
                continue
            node_versions[ref] = version
            nodes[ref] = codec["world"](float(n.get("lon")), float(n.get("lat")))
        for group, dest in [("way", ways), ("relation", rels)]:
            for w in tree.findall(group):
                if w.get("id") not in dest or int(w.get("version")) >= int(
                    dest[w.get("id")].get("version")
                ):
                    dest[w.get("id")] = w
    tags = lambda w: {t.get("k"): t.get("v") for t in w.findall("tag")}

    def coords(w):
        refs = [n.get("ref") for n in w.findall("nd")]
        return [nodes[r] for r in refs] if all(r in nodes for r in refs) else []

    buildings, land, reserved, paths, parts = [], [], [], [], []
    member_ids = set()
    entities = {}

    def collect(w, t, p, suffix=""):
        if p.is_empty or not p.is_valid:
            return
        ref = w.tag[0] + w.get("id")
        if ref in tracked or (track_tags is not None and track_tags(t)):
            info = entities.setdefault(
                ref,
                dict(
                    parts=[],
                    tags=t,
                    version=w.get("version"),
                    edited=w.get("timestamp"),
                ),
            )
            info["parts"].append(p)
        if t.get("building:part", "no") != "no":
            parts.append(p)
        if t.get("building", "no") not in (
            "no",
            "construction",
            "ruins",
            "demolished",
            "roof",
            "proposed",
        ):
            if not any(
                k in t
                for k in (
                    "construction",
                    "demolished:building",
                    "min_height",
                    "building:min_level",
                    "building:part",
                )
            ):
                ref = w.tag[0] + w.get("id") + "@" + w.get("version")
                buildings.append((ref + suffix, p, t))
        if t.get("landuse") in ("residential", "commercial", "industrial", "retail"):
            land.append(p)
        if (
            t.get("landuse")
            in (
                "construction",
                "brownfield",
                "cemetery",
                "railway",
                "greenfield",
                "forest",
                "allotments",
            )
            or t.get("leisure")
            or t.get("natural")
            or t.get("amenity")
            in (
                "school",
                "hospital",
                "university",
                "kindergarten",
                "parking",
                "college",
                "place_of_worship",
            )
            or t.get("aeroway")
        ):
            reserved.append(p)

    for w in rels.values():
        t = tags(w)
        if t.get("type") != "multipolygon" or not set(t) & {
            "building",
            "building:part",
            "landuse",
            "leisure",
            "natural",
            "amenity",
            "aeroway",
        }:
            continue
        ls = defaultdict(list)
        members = w.findall("member")
        if any(m.get("type") != "way" or m.get("ref") not in ways for m in members):
            continue
        lines = [coords(ways[m.get("ref")]) for m in members]
        if any(len(line) < 2 for line in lines):
            continue
        for m, line in zip(members, lines):
            ls[m.get("role") or "outer"].append(LineString(line))
        if not ls["outer"]:
            continue

        def assembled(lines):
            pieces, *errors = polygonize_full(lines)
            return (
                None
                if any(not e.is_empty for e in errors)
                else union_all(list(get_parts(pieces)))
            )

        outer = assembled(ls["outer"])
        inner = assembled(ls["inner"])
        if outer is None or inner is None:
            continue
        components = sorted(get_parts(outer.difference(inner)), key=lambda g: g.bounds)
        for no, p in enumerate(components):
            collect(w, t, p, "#" + str(no + 1) if len(components) > 1 else "")
        if "building" in t:
            member_ids.update(m.get("ref") for m in members)
    for wid, w in ways.items():
        t = tags(w)
        pts = coords(w)
        if len(pts) < 2:
            continue
        if ("highway" in t or "railway" in t) and t.get("tunnel", "no") == "no":
            k = t.get("highway")
            half = (
                9
                if k in ("motorway", "trunk")
                else 6
                if k in ("primary", "secondary")
                else 3
                if k in ("residential", "tertiary") or "railway" in t
                else 1.1
            )
            paths.append(LineString(pts).buffer(half))
        if len(pts) > 3 and pts[0] == pts[-1]:
            p = Polygon(pts)
            if wid not in member_ids:
                collect(w, t, p)
            if "w" + wid in tracked and "w" + wid not in entities:
                entities["w" + wid] = dict(
                    parts=[p.buffer(0)],
                    tags=t,
                    version=w.get("version"),
                    edited=w.get("timestamp"),
                )
    return buildings, land, reserved, paths, parts, entities


def bake(args):
    islands = {
        k: Polygon(v)
        for k, v in read(geo / "islands.json").items()
        if k in ("xiamen", "gulangyu")
    }
    shore = union_all(list(islands.values()))
    features = read(args.overture)["features"]
    archived = {}
    for f in features:
        t = f["properties"]["sources"][0]
        if t["dataset"] == "OpenStreetMap":
            ref = t["record_id"].split("@")[0]
            archived[ref] = affinity.affine_transform(
                shape(f["geometry"]),
                [101220, 0, 0, -111100, -118.125 * 101220, 24.48 * 111100],
            )
    map_files = sorted(args.maps.glob("[0-9]-[0-9].osm"))
    osm, land, blocked, roads, parts, entities = osm_sources(
        [*map_files, args.island], archived
    )
    coverage_bounds = []
    for path in [*map_files, args.island]:
        bounds = next(
            node
            for _, node in ET.iterparse(path, events=("end",))
            if node.tag == "bounds"
        ).attrib
        minx, maxz = codec["world"](float(bounds["minlon"]), float(bounds["minlat"]))
        maxx, minz = codec["world"](float(bounds["maxlon"]), float(bounds["maxlat"]))
        coverage_bounds.append(box(minx, minz, maxx, maxz))
    capture = {
        name: dict(
            areaM2=p.area,
            uncoveredByGridM2=p.difference(union_all(coverage_bounds[:-1])).area,
            uncoveredAfterIslandWindowM2=p.difference(union_all(coverage_bounds)).area,
        )
        for name, p in islands.items()
    }
    landtree = STRtree(land)
    for lake in read(geo / "inland-water.json")["water"]:
        rings = [list(zip(r[::2], r[1::2])) for r in lake["rings"]]
        blocked.append(Polygon(rings[0], rings[1:]).buffer(1))
    for k, f, l, *flat in read(geo / "urban-streets.json")["roads"]:
        if not f & 2 and len(flat) >= 4:
            roads.append(
                LineString(zip(flat[::2], flat[1::2])).buffer(
                    [0.8, 1.8, 2.7, 3.85, 5.25, 6.8, 9][k + 1]
                )
            )
    for w in read(root / "src/island-road-survey.json")["ways"]:
        if not w["flags"] & 2:
            roads.append(LineString(w["points"]).buffer(w["width"] / 2 + 0.5))
    overlay = read(geo / "residential-blocks.json")
    blocked.extend(box(*b) for b in overlay["protectedOldTownBounds"])
    owned_rings = json.loads(
        subprocess.check_output(
            ["node", "tools/island-footprint-reservations.mjs", "--building-rings"],
            cwd=root,
            text=True,
        )
    )
    blocked.extend(Polygon(ring).buffer(0) for ring in owned_rings)
    for site in read(root / "src/public-service-sites.json"):
        for item in [*site["buildings"], *site.get("reserved", [])]:
            rings = item["rings"]
            blocked.append(Polygon(rings[0], rings[1:]))

    # Previously reviewed streets and their pedestrian surfaces.
    blocked.extend(
        [
            box(-2250, 780, -1920, 1135),
            box(-2395, 15, -1925, 290),
            box(-6755, 3400, -6485, 3605),
        ]
    )
    for site in read(root / "src/residential-courts.json")["sites"]:
        blocked.append(Polygon(site["parcel"]).buffer(12))
    for site in read(root / "src/gulangyu-lane-houses.json"):
        blocked.extend([Polygon(b["ring"]).buffer(10) for b in site["buildings"]])
    for plan in overlay["blocks"]:
        blocked.extend(Polygon(r["rings"][0]) for r in plan["roofs"])
    for site in read(root / "src/island-workplaces.json"):
        blocked.append(box(*site["bounds"]))
    for name in ("winland-ifc-layout", "torch-huizhi-layout"):
        blocked.append(box(*read(root / f"src/{name}.json")["bounds"]))
    for site in [
        *read(root / "src/lianqian-survey.json").values(),
        read(root / "src/ruijing-survey.json"),
    ]:
        blocked.extend(
            Polygon(b["rings"][0], b["rings"][1:]) for b in site.get("buildings", [])
        )

    base = list(codec["read_city"](geo / "city-layout.bin"))
    known = [b for b in base if b.flags & 132 != 128]
    tree = STRtree([b.poly for b in known])
    # The legacy XMC1 discarded IDs. Recover identity only where a versioned
    # archived OSM outline uniquely matches the legacy map record, including holes.
    # A missing ID by itself never constitutes a deletion.
    histories = read(review / "osm-deletions.json")
    retired = {}
    revisions = {}
    lifecycle = []
    checked = 0
    for ref, previous in archived.items():
        if not shore.covers(previous.representative_point()):
            continue
        checked += 1
        current = entities.get(ref)
        if current:
            latest = union_all(current["parts"])
            kind = current["tags"].get("building", "no")
            if kind in (
                "no",
                "roof",
                "ruins",
                "construction",
                "demolished",
                "proposed",
            ):
                reason = "use:" + kind
            elif latest.hausdorff_distance(previous) > 0.65:
                reason = "shape"
            else:
                continue
            version = current["version"]
            stamp = current["edited"]
        elif ref in histories:
            deletion = histories[ref]
            if deletion["visible"]:
                continue
            reason = "deleted-map-id"
            version = deletion["version"]
            stamp = deletion["edited"]
        else:
            lifecycle.append(dict(id=ref, reason="missing-identity-unverified"))
            continue
        matches = []
        for i in tree.query(previous):
            roof = known[i]
            if roof.base or not roof.flags & 16 or not roof.poly.is_valid:
                continue
            score = (
                previous.intersection(roof.poly).area / previous.union(roof.poly).area
            )
            if score >= 0.82:
                matches.append((int(i), roof, score))
        event = dict(
            id=ref, version=version, edited=stamp, reason=reason, matches=len(matches)
        )
        lifecycle.append(event)
        if len(matches) != 1:
            continue
        i, old, score = matches[0]
        retired[i] = old
        event["legacyIoU"] = round(score, 4)
        if reason == "shape":
            revisions[ref] = old
        else:
            blocked.append(previous)
    # Preserve courtyards in the extant mapped complexes during automated infill.
    court_voids = [
        Polygon(r) for b in known for r in b.poly.interiors if Polygon(r).is_valid
    ]
    avoid = STRtree([*blocked, *roads, *parts, *court_voids])

    def sector(p):
        x, z = p.representative_point().coords[0]
        if islands["gulangyu"].covers(p.representative_point()):
            return "gulangyu"
        if z < -3900:
            return "north"
        if z > 2200:
            return "south"
        return "west" if x < -1900 else "east" if x > 2200 else "central"

    alltree = STRtree([b.poly for b in base])
    stats = defaultdict(Counter)
    grids = defaultdict(Counter)

    def cell_for(p):
        pt = p.representative_point()
        return f"{int(pt.x // 1000)},{int(pt.y // 1000)}"

    for b in base:
        if shore.covers(b.poly.representative_point()):
            kind = "frontageDisabled" if b.flags & 132 == 128 else "baseRecords"
            stats[sector(b.poly)][kind] += 1
            grids[cell_for(b.poly)][kind] += 1
            if kind == "baseRecords":
                key = (
                    "interpretedBase"
                    if b.flags & 132 == 132
                    else "overtureBase"
                    if b.flags & 4
                    else "mapBase"
                    if b.flags & 16
                    else "cmabBase"
                )
                stats[sector(b.poly)][key] += 1
    candidates = [(id, p, t, "osm") for id, p, t in osm]
    for f in features:
        t = f["properties"]
        src = t["sources"][0]
        if src["dataset"] != "doi:10.5281/zenodo.8174931" or t.get("has_parts"):
            continue
        # Whole features from GERS, never clipped at a map grid boundary.
        g = shape(f["geometry"])
        components = sorted(get_parts(g), key=lambda geom: geom.bounds)
        for no, component in enumerate(components):
            if component.geom_type != "Polygon":
                continue
            p = affinity.affine_transform(
                component, [101220, 0, 0, -111100, -118.125 * 101220, 24.48 * 111100]
            )
            ref = t["id"] + ("#" + str(no + 1) if len(components) > 1 else "")
            candidates.append((ref, p, {}, "EAB"))
    scl = rasterio.open(args.scl)
    transform = Transformer.from_crs("EPSG:4326", scl.crs, always_xy=True)
    region = from_bounds(
        *transform_bounds("EPSG:4326", scl.crs, 118.049, 24.416, 118.203, 24.565),
        scl.transform,
    )
    window = (
        region.round_offsets()
        .round_lengths()
        .intersection(Window(0, 0, scl.width, scl.height))
    )
    classes = scl.read(1, window=window)
    chosen = []
    occupied = defaultdict(list)
    for id, p, t, source in sorted(candidates, key=lambda r: (r[3] != "osm", r[0])):
        if not p.is_valid or p.area < 20 or p.area > 50000 or not shore.covers(p):
            continue
        raw = p
        p = set_precision(set_precision(p, 0.5), 0)
        if p.geom_type != "Polygon" or p.is_empty or not shore.covers(p):
            continue
        # Discard narrow/fragmentary records that the half-metre codec distorts.
        if (
            len(p.interiors) != len(raw.interiors)
            or p.intersection(raw).area / p.union(raw).area < 0.90
        ):
            continue
        if len(avoid.query(p, predicate="intersects")):
            continue
        hits = [
            known[i]
            for i in tree.query(p)
            if i not in retired and p.intersection(known[i].poly.buffer(0)).area > 0.01
        ]
        old = revisions.get(id.split("@")[0]) if source == "osm" else None
        if hits:
            # Upgrade only an unambiguous whole CMAB roof. Preserve reviewed blocks,
            # tagged/published heights, complexes, building parts and courtyard interiors.
            if source != "osm" or len(hits) != 1:
                continue
            old = hits[0]
            if (
                old.base
                or old.flags & (128 | 16 | 8 | 4 | 2)
                or old.poly.interiors
                or not old.poly.is_valid
            ):
                continue
            if p.intersection(old.poly).area / p.union(old.poly).area < 0.72:
                continue
            if len(avoid.query(old.poly, predicate="intersects")):
                continue
        x, z = p.representative_point().coords[0]
        landids = landtree.query(p, predicate="within")
        near = [
            known[i]
            for i in tree.query(p.buffer(120))
            if not known[i].base
            and known[i].poly.distance(p) < 120
            and 0.45 * p.area < known[i].poly.area < 2.2 * p.area
        ]
        if source == "EAB":
            if not len(landids) or len(near) < 2 or not 70 < p.area < 1600:
                continue
            row, col = scl.index(
                *transform.transform(118.125 + x / 101220, 24.48 - z / 111100)
            )
            row -= int(window.row_off)
            col -= int(window.col_off)
            if not (
                0 <= row < classes.shape[0]
                and 0 <= col < classes.shape[1]
                and classes[row, col] == 5
            ):
                continue
        minx, minz, maxx, maxz = p.bounds
        cells = [
            (i, j)
            for i in range(int(minx // 100), int(maxx // 100) + 1)
            for j in range(int(minz // 100), int(maxz // 100) + 1)
        ]
        if any(p.intersection(q).area > 0.01 for cell in cells for q in occupied[cell]):
            continue
        for cell in cells:
            occupied[cell].append(p)
        h = None
        for k, mul in [("height", 1), ("building:levels", 3.15)]:
            s = t.get(k, "").strip()
            if re.fullmatch(r"\d+(\.\d+)?( m)?", s):
                v = float(s.split()[0]) * mul
                if 2.5 <= v <= 350:
                    h = v
                    break
        flags = 16 if source == "osm" else 4
        if h is not None:
            flags |= 2
        elif old and old.flags & 1:
            h = old.height
            flags |= 1
        else:
            h = (
                median(
                    [
                        b.height
                        for b in sorted(near, key=lambda b: b.poly.distance(p))[:5]
                    ]
                )
                if near
                else (6.3 if p.area < 150 else 9.45)
            )
        use = (
            1
            if t.get("building")
            in ("residential", "house", "apartments", "detached", "terrace")
            else 4
            if t.get("building") in ("warehouse", "industrial")
            else 0
        )
        chosen.append((id, source, p, h, flags, use, old, raw))
    # Consult the same authored exclusions used by the normal city entry before baking.
    points = []
    for _, _, p, *_ in chosen:
        edge = p.exterior
        points.append(
            dict(
                ring=list(edge.coords)[:-1],
                points=[
                    p.representative_point().coords[0],
                    *[
                        edge.interpolate(i).coords[0]
                        for i in range(0, int(edge.length) + 1, 5)
                    ],
                ],
            )
        )
    skip = json.loads(
        subprocess.check_output(
            ["node", "tools/island-footprint-reservations.mjs"],
            input=json.dumps(points),
            text=True,
            cwd=root,
        )
    )

    def rings(p):
        return [list(r.coords)[:-1] for r in [p.exterior, *p.interiors]]

    records = []
    index = []
    upgrades = [rings(b.poly) for b in retired.values()]
    samples = {}
    audit = Counter()
    audit["archivedOsmIdsChecked"] = checked
    for b in retired.values():
        stats[sector(b.poly)]["legacyLifecycleRetired"] += 1
    for no, (id, source, p, h, flags, use, old, raw) in enumerate(chosen):
        if skip[no]:
            continue
        records.append(codec["Roof"](p, h, 0, use, flags).pack())
        section = sector(p)
        stats[section][source] += 1
        pt = p.representative_point()
        cell = f"{int(pt.x // 1000)},{int(pt.y // 1000)}"
        grids[cell][source] += 1
        index.append([id, source, cell])
        if old:
            if id.split("@")[0] in revisions:
                stats[section]["replacedOsm"] += 1
            else:
                upgrades.append(rings(old.poly))
                stats[section]["replacedCMAB"] += 1
        stats[section]["mappedHeight" if flags & 2 else "estimatedHeight"] += 1
        stats[section]["interiorRings"] += len(p.interiors)
        iou = p.intersection(raw).area / p.union(raw).area
        previous = [base[i].poly.buffer(0) for i in alltree.query(raw)]
        before = max(
            (q.intersection(raw).area / q.union(raw).area for q in previous), default=0
        )
        audit["beforeNoIntersectingBase"] += before == 0
        audit["beforeHasSourceMatch90"] += before >= 0.90
        if section not in samples or (old and not samples[section]["upgrade"]):
            samples[section] = dict(
                id=id,
                source=source,
                upgrade=bool(old),
                x=round(pt.x, 1),
                z=round(pt.y, 1),
                beforeIoU=round(before, 4),
                afterIoU=round(iou, 4),
                area=round(p.area, 1),
                originalRing=list(raw.exterior.coords)[:-1],
                bakedRing=list(p.exterior.coords)[:-1],
            )
        audit["comparedRings"] += 1
        audit["sourceIoUBelow90"] += iou < 0.90
        assert len(p.interiors) == len(raw.interiors)
    write_text(
        root / "src/island-footprint-upgrades.json",
        json.dumps(upgrades, separators=(",", ":")) + "\n",
    )
    current_gers = {f["properties"]["id"]: f for f in features}
    parcel_matches = []
    for block in overlay["blocks"]:
        for roof in block["roofs"]:
            if len(roof["id"]) != 36:
                continue
            item = current_gers.get(roof["id"])
            if not item:
                continue
            p = Polygon(roof["rings"][0], roof["rings"][1:])
            q = affinity.affine_transform(
                shape(item["geometry"]),
                [101220, 0, 0, -111100, -118.125 * 101220, 24.48 * 111100],
            )
            parcel_matches.append(p.intersection(q).area / p.union(q).area)
    audit["previousParcelGersMatched"] = len(parcel_matches)
    audit["previousParcelMinIoU"] = (
        round(min(parcel_matches), 4) if parcel_matches else None
    )
    for i in range(-8, 8):
        for j in range(-9, 7):
            if (
                shore.intersection(
                    box(i * 1000, j * 1000, (i + 1) * 1000, (j + 1) * 1000)
                ).area
                > 0
            ):
                grids[f"{i},{j}"]
    write_bytes(
        geo / "island-footprints.bin",
        struct.pack("<4sI", b"XMC1", len(records)) + b"".join(records),
    )
    review.mkdir(parents=True, exist_ok=True)
    write_text(review / "records.json", json.dumps(index, separators=(",", ":")) + "\n")
    write_text(
        review / "coverage.json",
        json.dumps(
            dict(
                sectors=stats,
                cells=grids,
                samples=samples,
                qa=audit,
                windowCoverage=capture,
                osmLifecycle=lifecycle,
            ),
            indent=2,
        )
        + "\n",
    )
    print(len(records), dict(stats))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for k in ("maps", "island", "overture", "scl"):
        parser.add_argument("--" + k, type=Path, required=True)
    bake(parser.parse_args())
