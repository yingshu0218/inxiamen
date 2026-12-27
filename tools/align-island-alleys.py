"""Rebuild the courtyard patches affected by the district-06 lane survey.

Pass previous and current meshes from export-island-alleys.mjs, the previous
checkout and an empty output folder. Only the additional paving is reserved.
The result is a set of source packets for the usual court mesh bake.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as s

tools = Path(__file__).resolve().parent
alley = runpy.run_path(str(tools / "audit-island-alleys.py"))
align = runpy.run_path(str(tools / "align-island-courts.py"))
ground, step, read = align["ground"], align["step"], align["read"]


def changed_surfaces(before, after):
    def keys(rows):
        return np.ascontiguousarray(rows, dtype="<f4").reshape(-1, 9).view("V36").ravel()
    old, new = alley["triangles"](before), alley["triangles"](after)
    regions = []
    for level, rows in new.items():
        changed = rows[~np.isin(keys(rows), keys(old[level]))]
        shapes = s.polygons(changed[:, :, [0, 2]])
        regions.extend(shapes[s.area(shapes) > 1e-8])
    return s.union_all(regions)


def reserve(payload, origin, surface, paving):
    _, layers, trees, edges = payload
    # Preserve hard surfaces that take a pedestrian to an active entrance.
    for i, layer in enumerate(layers):
        align["trim_layer"](layer, origin, surface if i in (2, 3) else paving)
    crowns = np.reshape(trees, (-1, 2))
    keep = ~s.dwithin(s.points(crowns * step + origin), surface, 1.31)
    payload[2] = crowns[keep].ravel().tolist()
    # The rim is 27 cm wide. Shorten intersected runs and keep their ends
    # outside the road, including the quantisation allowance.
    segments = np.reshape(edges, (-1, 2, 2))
    runs = s.linestrings(segments * step + origin)
    cut = s.dwithin(runs, surface, .16)
    result = []
    for j, line in enumerate(runs):
        if not cut[j]:
            result.extend(segments[j].ravel().tolist())
            continue
        for part in s.get_parts(line.difference(surface.buffer(.16))):
            if part.length > 1:
                ends = s.get_coordinates(part)[[0, -1]]
                result.extend(np.rint((ends - origin) / step).astype(int).ravel().tolist())
    payload[3] = result


def reset_landing(layers, origin, retired):
    # Keep a level public apron in place of the orange private threshold.
    # Transfer the colour only on the retired area without adding a decal.
    xy, faces = layers[5]
    if not faces:
        return
    points = np.reshape(xy, (-1, 2)) * step + origin
    patches = s.polygons(points[np.reshape(faces, (-1, 3))])
    hits = s.intersects(retired, patches)
    if not hits.any():
        return
    cut = s.intersection(patches[hits], retired, grid_size=step)
    pieces = s.get_parts(s.constrained_delaunay_triangles(s.get_parts(cut)))
    if len(pieces):
        geo = s.get_coordinates(pieces).reshape(-1, 4, 2)[:, :3]
        coords, indices = ground["encode_triangles"](geo, origin)
        base, triangles = layers[0]
        triangles.extend([i + len(base) // 2 for i in indices])
        base.extend(coords)
        align["trim_layer"](layers[5], origin, retired)


def update(args):
    manifest = read(tools.parent / "public/geo/city-blocks/manifest.json")
    size = manifest["cellMeters"]
    index = read(args.base / "src/residential/grounds-index.json")
    fronts = read(tools / "data/residential-links.json")["fronts"]
    active = ground["revised_fronts"](fronts)
    protected = s.union_all([ground["doorstep"](f)[1] for f in active]).buffer(.12)
    withdrawn = ground["retired_survey_fronts"]()
    retired = s.union_all([ground["doorstep"](f)[2] for f in fronts if f[0] in withdrawn])
    retired = retired.buffer(.08).difference(protected)
    surface = changed_surfaces(args.before, args.after).buffer(.04)
    paving = surface.difference(protected)
    for mask in (retired, surface, paving):
        s.prepare(mask)
    changed, extents = {}, {}
    args.dest.mkdir(exist_ok=True)
    for tile in manifest["tiles"]:
        key = tile["id"]
        if key not in index:
            continue
        origin = np.array(tile["grid"]) * size
        bounds = s.box(*origin, *(origin + size))
        path = args.base / "public/geo/residential-grounds" / index[key]
        original = gzip.decompress(path.read_bytes())
        payload = json.loads(original)
        assert payload[0] == key
        if surface.distance(bounds) < 2:
            reserve(payload, origin, surface, paving)
        if retired.intersects(bounds):
            reset_landing(payload[1], origin, retired)
        extra = ground["extra_bounds"](payload, tile, size)
        if extra:
            extents[key] = extra
        if payload == json.loads(original):
            continue
        data = gzip.compress(json.dumps(payload, separators=(",", ":")).encode(), compresslevel=6, mtime=0)
        name = key + "-" + hashlib.sha256(data).hexdigest()[:12] + ".json.gz"
        (args.dest / name).write_bytes(data)
        changed[key] = [name, extra]
    assert len(index) == sum(tile["id"] in index for tile in manifest["tiles"])
    (args.dest / "changed.json").write_text(json.dumps(changed, indent=2) + "\n")
    (args.dest / "extents.json").write_text(json.dumps(extents, sort_keys=True) + "\n")
    print(len(index), "courts,", len(extents), "extended bounds, changed", list(changed))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for arg in ("before", "after", "base", "dest"):
        cli.add_argument(arg, type=Path)
    update(cli.parse_args())
