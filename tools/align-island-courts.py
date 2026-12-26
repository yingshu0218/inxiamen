"""Update existing courtyard packets only under the revised ground outlines.

Usage: python tools/align-island-courts.py OUTPUT_DIRECTORY [BASE_CHECKOUT] [--commerce]
Use --commerce when starting from the already aligned island-01 revision.
The ordinary route to the north and south of way 1580173221 is inferred.
Keep both entrances and stop the two stubs outside the surveyed walls.
"""
from pathlib import Path
import gzip
import hashlib
import json
import runpy
import sys

import numpy as np
import shapely as s

root = Path(__file__).resolve().parents[1]
ground = runpy.run_path(str(root/'tools/prepare-residential-grounds.py'))
step = ground['STEP']
read = ground['read']


def trim_layer(layer, origin, mask):
    xy, faces = layer
    if not faces:
        return False
    points = np.reshape(xy, (-1, 2)) * step + origin
    triangles = points[np.reshape(faces, (-1, 3))]
    patches = s.polygons(triangles)
    hit = s.intersects(mask, patches)
    if not hit.any():
        return False
    # Clip individual faces. Re-triangulating the whole apron can change
    # the slope across a tile boundary or disconnect the street entry.
    cut = s.difference(patches[hit], mask, grid_size=step)
    extra = s.get_parts(s.constrained_delaunay_triangles(s.get_parts(cut)))
    keep = np.concatenate((triangles[~hit], s.get_coordinates(extra).reshape(-1, 4, 2)[:, :3]))
    layer[:] = ground['encode_triangles'](keep, origin) if len(keep) else ([], [])
    return True


def update(dest, base=root, commerce=False):
    dest.mkdir(exist_ok=True, parents=True)
    index = read(base/'src/residential/grounds-index.json')
    edits = read(root/'src/island-housing-adjustments.json')
    blocks = [] if commerce else [s.Polygon(r[0], r[1:]) for _, _, parts, _ in edits for r in parts]
    # Include ground plates only. The Wanda caps already have a surveyed host.
    for site in read(root/'src/island-commercial-sites.json'):
        for part in site['parts']:
            if part['kind'].startswith('cap'):
                continue
            blocks.append(s.Polygon(part['ring']))
    buildings = np.array(blocks)
    tree = s.STRtree(buildings)
    size = read(root/'public/geo/city-blocks/manifest.json')['cellMeters']
    # Areas use immutable survey IDs, independent of the new export order.
    fronts = read(root/'tools/data/residential-links.json')['fronts']
    source = {row[0]:row for row in fronts}
    current = {row[0]:row for row in ground['revised_fronts'](fronts)}
    retired = ground['doorstep'](source[6566])[0].buffer(.1)
    prior = s.Polygon()
    if not commerce:
        retired = retired.union(ground['doorstep'](source[8846])[0].buffer(.1))
        prior = ground['doorstep'](source[1063])[2].buffer(.04)
    landing = ground['doorstep'](current[1063])[2]
    changed = {}
    for key, name in index.items():
        origin = np.array(list(map(int, key.split('_')))) * size
        bounds = s.box(*origin, *(origin + size))
        ids = tree.query(bounds, predicate='dwithin', distance=2)
        if not len(ids) and not (bounds.intersects(retired) or bounds.intersects(prior)):
            continue
        source = base/'public/geo/residential-grounds'/name
        payload = json.loads(gzip.decompress(source.read_bytes()))
        cell, layers, trees, edges = payload
        assert cell == key
        mask = s.union_all(s.buffer(buildings[ids], .32, join_style='mitre'))
        s.prepare(mask)
        # Walks, planted areas and entrances outside the actual buildings
        # stay on their original survey. Only the inferred asphalt needs a gap.
        asphalt = trim_layer(layers[4], origin, mask)
        crowns = np.reshape(trees, (-1, 2))
        keep = ~s.intersects(mask, s.points(crowns*step+origin))
        front = False
        if bounds.intersects(retired):
            front = trim_layer(layers[1], origin, retired)
            front |= trim_layer(layers[5], origin, retired)
        if bounds.intersects(prior):
            front |= trim_layer(layers[5], origin, prior.difference(landing))
        if not asphalt and not front and keep.all():
            continue
        payload[2] = crowns[keep].ravel().tolist()
        raw = gzip.compress(json.dumps(payload, separators=(',', ':')).encode(), compresslevel=6, mtime=0)
        file = key+'-'+hashlib.sha256(raw).hexdigest()[:12]+'.json.gz'
        if name != file:
            (dest/file).write_bytes(raw)
            changed[key] = file
            print(key, int(asphalt), int((~keep).sum()), int(front))
    (dest/'changed.json').write_text(json.dumps(changed, indent=2)+'\n')


if __name__ == '__main__':
    update(*(Path(p) for p in sys.argv[1:] if p != '--commerce'), commerce='--commerce' in sys.argv)
