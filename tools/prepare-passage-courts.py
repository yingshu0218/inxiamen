"""Clip existing garden beds, paving, trees and curbs to the installed lanes.

python tools/prepare-passage-courts.py ALLEY_BIN BASE_CHECKOUT
Use export-island-alleys.mjs after rebuilding street cells, with the original
v33 court packets in BASE_CHECKOUT. Then run node tools/pack-courts.mjs.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as s

ROOT = Path(__file__).resolve().parents[1]
common = runpy.run_path(str(ROOT/'tools/prepare-tapu-courts.py'))
read, size, step = common['read'], common['size'], common['step']
packets = Path('public/geo/residential-grounds')
index = Path('src/residential/grounds-index.json')


def paving_index(triangles):
    selected = []
    for row, points, width in read(ROOT/'src/island-passage-lanes.json'):
        line = s.LineString(points or np.reshape(row[3:], (-1, 2)))
        selected.append(line.buffer((width or [1.6, 3.6, 5.4][row[0]+1])/2 + .12))
    strips = s.STRtree(selected)
    pieces = []
    for level in common['survey']['triangles'](triangles).values():
        faces = s.polygons(level[:, :, [0, 2]])
        faces = faces[s.area(faces) > 1e-8]
        i, j = strips.query(faces, predicate='intersects')
        # Both detail levels can touch the same courtyard. Keep the actual
        # cross section at corners, even where an adjacent strip joins it.
        pieces.extend(s.intersection(faces[i], strips.geometries[j]))
    return s.STRtree([p for p in pieces if p.area > 1e-7])


# Match each surveyed courtyard to the road it joins. Some alleys ended
# inside the former, wider paving. Fill the apron up to the new kerb even
# where the centreline of the street itself has not moved.
entrances = {
    'andou': (832, -5116, 811, -5088),
    'fanghu-north': (1974, -4855, 1938, -4804),
    'gaoqi-northwest': (-1432, -7829, -1398, -7773),
    'shapowei-north': (-4518, 3944, -4491, 3929),
    'fangzhong-south': (162, -5541, 325, -5431),
    'jinshang-northwest': (694, -5690, 589, -5614),
    'gaoqi-pond': (-1861, -7802, -1814, -7818),
    'jinshang-east-rows': (1734, -1471, 1807, -1703),
    'hubin-middle-south': (-3093, 1740, -3022, 1702),
}


def connect_entries(triangles, out):
    from residential_alleys import alley_index, load_villages
    roads = read(ROOT/'src/island-passage-lanes.json')
    alignments = {tuple(row[3:7]): (row, points, width) for row, points, width in roads
                  if tuple(row[3:7]) in entrances.values()}
    assert len(alignments) == len(entrances)
    cells = {}
    for village in load_villages():
        if village['sample'] not in entrances:
            continue
        row, points, width = alignments[entrances[village['sample']]]
        original = s.LineString(np.reshape(row[3:], (-1, 2)))
        paved = s.LineString(points) if points else original
        edge = s.union_all([original, paved]).buffer(4)
        for layer, kind in [(4, 'drive'), (5, 'track'), (6, 'walk')]:
            network = alley_index([village], kind)
            hits = network.query(edge, predicate='intersects')
            if not len(hits):
                continue
            apron = s.union_all(network.geometries[hits]).intersection(edge)
            for cell in village.get('groundCells', [village['cell']]):
                cells.setdefault(cell, {}).setdefault(layer, []).append(apron)
    catalog = read(out/index)
    near = common['survey']['triangles'](triangles)['near']
    faces = s.polygons(near[:, :, [0, 2]])
    roads = s.STRtree(faces[s.area(faces) > 1e-8])
    for key, edits in sorted(cells.items()):
        origin = np.array(list(map(int, key.split('_'))))*size
        bounds = s.box(*origin, *(origin+size))
        strip = s.union_all([p for group in edits.values() for p in group]).intersection(bounds)
        if strip.area < .01:
            continue
        ident, layers, trees, edges = json.loads(gzip.decompress((out/packets/catalog[key]).read_bytes()))
        assert ident == key
        actual = common['union_local'](roads, strip, .05)
        # Work on the same 2 cm grid as the adjacent terrain and clip against
        # the physical road triangles. Do not mask a driveway with a walk.
        clip = strip.buffer(.004)
        extra = s.STRtree(s.get_parts(clip))
        s.prepare(clip)
        for layer in layers:
            common['trim_layer'](layer, origin, clip, extra)
        grid = common['ground']['terrain_grid'](*origin, size, {})
        used = actual.buffer(.008)
        for layer, polys in sorted(edits.items()):
            fresh = s.union_all(polys).intersection(bounds).difference(used)
            xy, ix = common['ground']['triangulate'](fresh, grid, origin, bounds.boundary)
            vertices, indices = layers[layer]
            offset = len(vertices)//2
            vertices.extend(xy)
            indices.extend(i+offset for i in ix)
            used = used.union(fresh)
            print('join', key, layer, round(fresh.area, 2), 'm2')
        runs = np.reshape(edges, (-1, 2, 2))
        keep = ~s.dwithin(s.linestrings(runs*step+origin), strip, .15)
        assert not s.intersects(s.points(np.reshape(trees, (-1, 2))*step+origin), strip).any(), key
        write_packet(out, catalog, [key, layers, trees, runs[keep].ravel().tolist()])
    (out/index).write_text(json.dumps(catalog, indent=2, sort_keys=True)+'\n')


def write_packet(out, catalog, data):
    key = data[0]
    blob = gzip.compress(json.dumps(data, separators=(',', ':')).encode(), compresslevel=6, mtime=0)
    new = key+'-'+hashlib.sha256(blob).hexdigest()[:12]+'.json.gz'
    (out/packets/new).write_bytes(blob)
    catalog[key] = new



def patch(triangles, base, out):
    catalog = read(base/index)
    paving = paving_index(triangles)
    (out/packets).mkdir(parents=True, exist_ok=True)
    (out/index.parent).mkdir(parents=True, exist_ok=True)
    for key, name in list(catalog.items()):
        origin = np.array(list(map(int, key.split('_'))))*size
        bounds = s.box(*origin, *(origin+size))
        local = paving.query(bounds, predicate='dwithin', distance=4)
        if not len(local):
            continue
        surface = s.union_all(paving.geometries[local], grid_size=.002)
        clip = surface.buffer(.06, quad_segs=2)
        s.prepare(clip)
        cell, layers, trees, edges = json.loads(gzip.decompress((base/packets/name).read_bytes()))
        assert cell == key and len(layers) == 8
        extra = s.STRtree(s.get_parts(surface.buffer(.09, quad_segs=2)))
        changed = [common['trim_layer'](layer, origin, clip, extra) for layer in layers]
        runs = np.reshape(edges, (-1, 2, 2))
        keep = ~s.dwithin(s.linestrings(runs*step+origin), clip, .19)
        coords = np.reshape(trees, (-1, 2))
        safe = ~s.dwithin(s.points(coords*step+origin), clip, .25)
        if not any(changed) and keep.all() and safe.all():
            continue
        data = [key, layers, coords[safe].ravel().tolist(), runs[keep].ravel().tolist()]
        write_packet(out, catalog, data)
        print(key, int((~safe).sum()), 'stems', int((~keep).sum()), 'curbs')
    (out/index).write_text(json.dumps(catalog, indent=2, sort_keys=True)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('triangles', type=Path)
    parser.add_argument('base', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT)
    args = parser.parse_args()
    patch(args.triangles, args.base, args.output)
    connect_entries(args.triangles, args.output)
