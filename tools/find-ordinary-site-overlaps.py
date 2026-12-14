# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Find ordinary building candidates intersecting evidenced site footprints."""
import argparse
import gzip
import json
from pathlib import Path

from shapely.geometry import Polygon, box
from shapely.strtree import STRtree


def polygon(rings):
    shape = Polygon(rings[0], rings[1:])
    if not shape.is_valid or shape.is_empty:
        raise ValueError("Site boundary has an invalid ring or courtyard")
    return shape


def read(path):
    return json.loads(path.read_bytes())


def find(manifest_path, sites):
    manifest = read(manifest_path)
    public = manifest_path.resolve().parents[2]
    shapes = [polygon(site["rings"]) for site in sites]
    tree = STRtree(shapes)
    matches = [[] for _ in sites]
    for tile in manifest["tiles"]:
        if not len(tree.query(box(*tile["bounds"]), predicate="intersects")):
            continue
        path = public / tile["near"]["url"].lstrip("/")
        with gzip.open(path, 'rt') as source:
            data = json.load(source)
        if data["id"] != tile["id"] or data["level"] != "near":
            raise ValueError(f'Unexpected asset for {tile["id"]}')
        for index, row in enumerate(data["records"]):
            footprint = Polygon(row["rings"][0], row["rings"][1:])
            if not footprint.is_valid:
                footprint = footprint.buffer(0)
            for i in tree.query(footprint, predicate="intersects"):
                overlap = footprint.intersection(shapes[i]).area
                if overlap <= .02:
                    continue
                matches[i].append({
                    "tile": tile["id"],
                    "row": index,
                    "id": row.get("id"),
                    "base": row.get("base", 0),
                    "datum": row.get("datum"),
                    "height": row["height"],
                    "rings": row["rings"],
                    "footprintM2": round(footprint.area, 3),
                    "insideSiteM2": round(overlap, 3),
                })
    return {
        "revision": manifest["revision"],
        "sites": [{"id": site["id"], "records": sorted(rows, key=lambda row: -row["insideSiteM2"])}
                  for site, rows in zip(sites, matches)],
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("manifest", type=Path)
    cli.add_argument("sites", type=Path, help='JSON array of {"id": "site-id", "rings": [...]}')
    args = cli.parse_args()
    print(json.dumps(find(args.manifest, read(args.sites)), ensure_ascii=False, indent=2))
