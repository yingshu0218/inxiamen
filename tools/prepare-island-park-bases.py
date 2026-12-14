# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "rasterio", "Pillow", "pyproj"]
# ///
"""Bake the ground component of selected mapped parks from the island OSM cache."""

import argparse
import json
import math
from pathlib import Path
import runpy
import xml.etree.ElementTree as ET

import numpy as np
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from shapely import STRtree, get_parts, union_all
from shapely.geometry import LineString, Point, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT / "public/geo"
SITE = ROOT / "src/parks/island-base"
read = lambda path: json.loads(path.read_text())
SIZE = 512
WALKS = {"footway", "path", "steps", "pedestrian"}
ROAD_WIDTHS = {
    "motorway": 12, "trunk": 8, "primary": 7, "secondary": 6,
    "tertiary": 5, "residential": 3.5, "service": 2.2, "unclassified": 3,
}


def tag_map(record):
    return {tag.get("k"): tag.get("v") for tag in record.findall("tag")}


def get_linework(files, project):
    nodes, ways = {}, {}
    for path in files:
        root = ET.parse(path).getroot()
        for item in root:
            if item.tag not in {"node", "way"}:
                continue
            target = nodes if item.tag == "node" else ways
            ident = item.get("id")
            version = int(item.get("version"))
            if ident not in target or version >= int(target[ident].get("version")):
                target[ident] = item
    points = {ident: project(float(n.get("lon")), float(n.get("lat"))) for ident, n in nodes.items()}
    walks, roads, planting, paved = [], [], [], []
    for ident, way in ways.items():
        tags = tag_map(way)
        highway = tags.get("highway", "")
        green = (tags.get("natural") in {"wood", "scrub"}
                 or tags.get("landuse") in {"forest", "grass"}
                 or tags.get("landcover") in {"grass", "trees"})
        built = (tags.get("building", "no") != "no"
                 or tags.get("amenity") in {"school", "parking"}
                 or tags.get("leisure") in {"pitch", "playground"}
                 or tags.get("landuse") == "construction")
        if not (highway or green or built or tags.get("railway")):
            continue
        refs = [node.get("ref") for node in way.findall("nd")]
        if len(refs) < 2 or any(ref not in points for ref in refs):
            continue
        xy = [points[ref] for ref in refs]
        if len(xy) > 3 and refs[0] == refs[-1]:
            polygon = Polygon(xy).buffer(0)
            if green:
                planting.append(polygon)
            if built:
                paved.append(polygon)
        on_ground = (tags.get("bridge", "no") == "no" and tags.get("tunnel", "no") == "no"
                     and tags.get("layer", "0") == "0")
        if not on_ground or tags.get("area") == "yes":
            continue
        line = LineString(xy)
        if line.length < 0.1:
            continue
        if highway in WALKS:
            if (tags.get("access") not in {"no", "private"} and tags.get("footway") != "crossing"
                    and tags.get("surface") not in {"grass", "sand"}):
                try:
                    width = min(5, max(1, float(tags["width"].removesuffix(" m"))))
                except (KeyError, ValueError):
                    width = 2.4 if highway == "pedestrian" else 1.65
                walks.append((ident, line, width, tags.get("surface", "")))
        elif highway or tags.get("railway") in {"rail", "light_rail"}:
            roads.append(line.buffer(ROAD_WIDTHS.get(highway.removesuffix("_link"), 3),
                                     cap_style="flat"))
    return walks, roads, planting, paved


def crop_features(items, tree, area):
    return [items[i] for i in tree.query(area, predicate="intersects")]


def full_geometry(items):
    return union_all([item for item in items if not item.is_empty])


def make_atlas(args):
    basis = runpy.run_path(str(ROOT / "tools/prepare-island-footprints.py"))
    files = sorted({path.resolve() for folder in args.maps for path in folder.glob("*.osm")})
    if not files:
        raise SystemExit("No OSM windows in --maps")
    source_files = [
        SITE / "sources.json",
        SITE.parent / "island-locations/foundations.json",
        *args.additional_sources,
    ]
    sites = [site for path in dict.fromkeys(path.resolve() for path in source_files) for site in read(path)]
    if len({site["id"] for site in sites}) != len(sites):
        raise ValueError("Park IDs must be unique across input files")
    keys = {"w" + s["way"] for s in sites}
    _, _, _, _, _, features = basis["osm_sources"](files, keys)
    paths, roads, greens, paved = get_linework(files, basis["codec"]["world"])
    water = []
    for body in read(GEO / "inland-water.json")["water"]:
        outer, *holes = [list(zip(r[::2], r[1::2])) for r in body["rings"]]
        water.append(Polygon(outer, holes).buffer(0))
    urban_buildings = read(args.city_bodies)
    if not isinstance(urban_buildings, list):
        raise SystemExit("Use the normal, already-filtered --service-bodies export")
    roofs = [Polygon(row["rings"][0], row["rings"][1:]).buffer(0)
             for row in urban_buildings if row.get("base", 0) < 2]
    authored_path = SITE.parent / "island/layout.json"
    authored = full_geometry(Polygon(site["boundary"]).buffer(0)
                             for site in read(authored_path).values()) if authored_path.is_file() else Polygon()
    # Keep mapped tree cover and existing photomap planting wherever buildings, hardscape,
    # water and vehicular routes leave actual land. Park polygons provide locality only.
    hardscape = [*water, *roads, *roofs, *paved]
    water_index = STRtree(water)
    hard_index, green_index, path_index = STRtree(hardscape), STRtree(greens), STRtree([p[1] for p in paths])
    land = Polygon(read(GEO / "islands.json")["xiamen"]).buffer(0)
    bounds = read(GEO / "xiamen-relief.json")
    urban = Image.open(GEO / "urban-surface.webp").getchannel("R")
    cols = min(3, len(sites))
    rows = math.ceil(len(sites) / cols)
    atlas = Image.new("RGB", (cols * SIZE, rows * SIZE))
    metadata, report = [], []
    existing = Polygon()
    for i, site in enumerate(sites):
        source = features["w" + site["way"]]
        if source["tags"].get("leisure") not in {"park", "garden"}:
            raise ValueError(site["name"])
        boundary = full_geometry(source["parts"]).intersection(land)
        assert boundary.is_valid and not boundary.is_empty and boundary.intersection(existing).area < 0.01
        existing = existing.union(boundary)
        authored_overlap = boundary.intersection(authored).area
        boundary = boundary.difference(authored)
        if boundary.is_empty:
            raise ValueError(f"{site['name']} is fully covered by its dedicated scene")
        hard = full_geometry(crop_features(hardscape, hard_index, boundary))
        usable = boundary.difference(hard)
        clearings = full_geometry(Polygon(r).buffer(0)
                                  for r in site.get("imagePlantingExclusions", []))
        plantable = usable.difference(clearings)
        plant = full_geometry(crop_features(greens, green_index, boundary)).intersection(plantable)
        lines, walk_shapes, refs = [], [], []
        candidates = [paths[idx] for idx in sorted(path_index.query(usable, predicate="intersects"))]
        candidates.extend((None, LineString(run["line"]), run["width"], "")
                          for run in site.get("imagePaths", []))
        for ident, line, width, surface in candidates:
            line = line.intersection(usable.buffer(-0.35))
            segments = [p for p in get_parts(line) if p.geom_type == "LineString" and p.length >= 3]
            if segments and ident:
                refs.append(ident)
            for p in segments:
                lines.append(p)
                walk_shapes.append((p.buffer(width / 2, cap_style="flat").intersection(usable),
                                    171 if surface in {"unpaved", "ground", "gravel", "dirt"} else 255))
        trail = full_geometry(p for p, _ in walk_shapes)
        assert usable.intersection(hard).area < .01 and trail.difference(usable).area < .01
        # Padding keeps linear filtering within one atlas tile.
        west, north, east, south = [round(v, 2) for v in boundary.bounds]
        west, north, east, south = west - 5, north - 5, east + 5, south + 5
        scale = 2
        pixels = SIZE * scale
        transform = Affine((east-west) / pixels, 0, west, 0, (south-north) / pixels, north)

        def paint(shapes):
            shapes = [(shape,value) for shape,value in shapes if not shape.is_empty]
            return rasterize(shapes, out_shape=(pixels, pixels), transform=transform,
                             dtype=np.uint8) if shapes else np.zeros((pixels, pixels), np.uint8)

        def urban_x(x):
            return (x - bounds["xmin"]) * urban.width / (bounds["xmax"] - bounds["xmin"])

        def urban_z(z):
            return (z - bounds["zmin"]) * urban.height / (bounds["zmax"] - bounds["zmin"])

        known_cover = np.asarray(urban.transform(
            (pixels, pixels), Image.Transform.EXTENT,
            (urban_x(west), urban_z(north), urban_x(east), urban_z(south)),
            Image.Resampling.BILINEAR,
        ))
        cover = np.maximum(np.where(known_cover >= 100, known_cover, 0), paint([(plant, 230)]))
        usable_mask = paint([(plantable, 1)])
        cover *= usable_mask
        path_mask = paint(walk_shapes)
        color = np.stack([cover, path_mask, np.zeros_like(cover)], axis=-1)
        tile = Image.fromarray(color).resize((SIZE, SIZE), Image.Resampling.BOX)
        col, row = i % cols, i // cols
        atlas.paste(tile, (col * SIZE, row * SIZE))
        centre = boundary.representative_point()
        camera = site.get("camera")
        if camera:
            centre = Point(*camera["target"])
            eye = Point(camera["view"][0],camera["view"][1])
            for point in (centre,eye):
                assert not len(water_index.query(point,predicate="intersects")), site["name"]
            assert boundary.covers(centre) and land.covers(eye), site["name"]
        elif len(water_index.query(centre,predicate="intersects")):
            if usable.is_empty:
                raise ValueError(f"{site['name']} has no usable land marker")
            centre = usable.representative_point()
        metadata.append({
            **{k: site[k] for k in ("id", "name", "district")},
            "bounds": [west, north, east - west, south - north],
            "tile": [col, row], "look": [round(centre.x, 2), round(centre.y, 2)],
        })
        if camera:
            metadata[-1]["camera"] = camera
        coverage = int(np.count_nonzero(cover))
        report.append({
            **{k: site[k] for k in ("id", "name", "district", "way")},
            "osmEditUTC": source["edited"], "osmVersion": source["version"],
            "boundaryM2": round(boundary.area, 1), "availableGroundM2": round(usable.area, 1),
            "dedicatedAreaExcludedM2": round(authored_overlap, 2),
            "plantingM2": round(coverage * transform.a * transform.e, 1),
            "walkSources": refs, "groundPathLengthM": round(sum(p.length for p in lines), 1),
            "groundPathM2": round(trail.area, 1),
            "hardscapeOverlapM2": round(trail.intersection(hard).area, 4),
            "groundPathRuns": len(lines),
        })
    atlas.save(GEO / "island-park-bases.png", optimize=True)
    (SITE / "atlas.json").write_text(json.dumps(
        {"columns": cols, "rows": rows, "sites": metadata},
        ensure_ascii=False, indent=2,
    ) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--maps", type=Path, nargs="+", required=True)
parser.add_argument("--city-bodies", type=Path, required=True)
parser.add_argument("--additional-sources", type=Path, nargs="*", default=[])
if __name__ == "__main__":
    make_atlas(parser.parse_args())
