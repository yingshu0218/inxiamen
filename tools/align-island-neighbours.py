# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Refit the Heshan and Huachang courtyard packets after the district 05 survey.

Run with OUTPUT_DIRECTORY and a base checkout at a1c0f83. The review only
writes candidate packets and a partial index. Repack the corresponding court
meshes after installation. No change to the public street network.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as s

align = runpy.run_path(str(Path(__file__).with_name("align-island-courts.py")))
ground = align["ground"]
root, read, step = ground["ROOT"], ground["read"], ground["STEP"]


def decoded(layer, origin):
    xy, index = layer
    return (np.reshape(xy, (-1, 2)) * step + origin)[np.reshape(index, (-1, 3))]


def around(triangles, scope):
    if not len(triangles):
        return s.Polygon()
    bounds = s.box(*triangles.min(1).T, *triangles.max(1).T)
    subset = triangles[s.intersects(bounds, scope)]
    return s.union_all(s.polygons(subset), grid_size=step)


def patch(tile, packet, cases, size):
    key, layers, trees, edges = packet
    origin = np.array(tile["grid"]) * size
    assert key == tile["id"] and len(layers) == 8
    prior = s.union_all([ground["polygon"](old) for _, old, _, parts in cases if parts])
    walls = s.union_all([ground["polygon"](part) for *_, parts in cases for part in parts])
    cell = s.box(*origin, *(origin + size))
    if key == "0_-3":
        assert cell.covers(prior.union(walls))
    else:
        # The southwest wing continues into the neighbouring cell,
        # where no pavement or planting intersects the new walls.
        assert cell.intersects(walls)
        walls = walls.intersection(cell)

    mask = walls.buffer(.04, join_style="mitre", mitre_limit=2)
    s.prepare(mask)
    for layer in layers:
        align["trim_layer"](layer, origin, mask)

    # The fictitious west wing left a long void across the five courtyards.
    # Rejoin the ground only inside its old footprint, on the terrain's
    # diagonals. Keep the sports track and existing paths on their own layers.
    if key == "0_-3":
        occupied = s.union_all([around(decoded(l, origin), prior) for l in layers], grid_size=step)
        apron = s.difference(prior.difference(mask), occupied, grid_size=step)
        grid = ground["terrain_grid"](*origin, size, {})
        fill = ground["triangulate"](apron, grid, origin)
        layers[0] = ground["encode_triangles"](
            np.concatenate([decoded(layers[0], origin), decoded(fill, origin)]), origin)

    # Keep tree counts and reuse the nearest clear bed. Rims end at the new
    # wall instead of continuing beneath the buildings.
    centres = np.reshape(trees, (-1, 2)) * step + origin
    planting = s.union_all([around(decoded(l, origin), walls.buffer(40)) for l in layers[2:4]])
    interior = planting.buffer(-1.35).difference(walls.buffer(2))
    for i in np.flatnonzero(s.intersects(mask, s.points(centres))):
        old = s.Point(centres[i])
        nearby = np.delete(centres, i, axis=0)
        nearby = nearby[np.linalg.norm(nearby - centres[i], axis=1) < 46]
        available = interior.difference(s.union_all(s.buffer(s.points(nearby), 3.5)))
        target = s.shortest_line(old, available)
        assert not target.is_empty and target.length < 40
        centres[i] = target.coords[-1]
        print(key, "tree", i, "moved (m)", round(target.length, 2))
    packet[2] = np.rint((centres - origin) / step).astype(int).ravel().tolist()
    borders = s.linestrings(np.reshape(edges, (-1, 2, 2)) * step + origin)
    pieces = s.get_parts(s.difference(borders, mask))
    pieces = pieces[s.length(pieces) > .02]
    if key == "0_-3":
        # A long bed edge runs parallel to the north facade. Allow for
        # the 27 cm rim on the mesh, not just its geometric centreline.
        line = s.LineString([(569.82, -3188.04), (598.14, -3177.36)])
        hit, = np.flatnonzero(s.equals_exact(pieces, line, .015, normalize=True))
        pieces[hit] = s.LineString(np.array(line.coords) + [.08, -.20])
    assert not s.intersects(s.buffer(pieces, .135, cap_style="flat"), walls).any()
    xy = s.get_coordinates(pieces)
    assert len(xy) == len(pieces) * 2
    packet[3] = np.rint((xy - origin) / step).astype(int).ravel().tolist()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("base", type=Path)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    before = read(args.base / "src/residential/grounds-index.json")
    edits = read(root / "src/island-neighbour-reviews.json")
    manifest = read(root / "public/geo/city-blocks/manifest.json")
    tiles = {tile["id"]: tile for tile in manifest["tiles"]}
    size = manifest["cellMeters"]
    changed = {}
    for key, numbers in [("0_-3", {7, 8, 10, 12, 13}), ("-3_-3", {20})]:
        path = args.base / "public/geo/residential-grounds" / before[key]
        row = json.loads(gzip.decompress(path.read_bytes()))
        cases = [record for record in edits if record[0] in numbers]
        assert sum(len(r[3]) for r in cases) == (6 if key == "0_-3" else 1)
        patch(tiles[key], row, cases, size)
        data = gzip.compress(json.dumps(row, separators=(",", ":")).encode(), compresslevel=6, mtime=0)
        name = key + "-" + hashlib.sha256(data).hexdigest()[:12] + ".json.gz"
        (args.output / name).write_bytes(data)
        changed[key] = [name, ground["extra_bounds"](row, tiles[key], size)]
    (args.output / "changed.json").write_text(json.dumps(changed, indent=2) + "\n")


if __name__ == "__main__":
    main()
