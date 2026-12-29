"""Check 3-D clearance independently of the ground-only street audits.

python tools/audit-island-passages.py CITY_JSON ALLEY_BIN
Use the same exports as audit-island-alleys.py. Check the delivered outlines
including upper floors and verify each changed street in the packed network.
"""
from pathlib import Path
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import math
import runpy

import numpy as np
from PIL import Image
import shapely as sh

tools = Path(__file__).resolve().parent
alleys = runpy.run_path(str(tools/'audit-island-alleys.py'))
clearance, read, geo = alleys['clearance'], alleys['read'], alleys['geo']


def check_paths():
    folder = geo/'street-stream'
    network = read(folder/'manifest.json')
    rows = Counter(tuple(row) for tile in network['tiles']
                   for row in json.loads(gzip.decompress((folder/tile['file']).read_bytes())))
    edits = read(tools.parent/'src/island-passage-lanes.json')
    moved = []
    for source, points, width in edits:
        assert source[0] in (-1, 0, 1) and not any(source[1:3])
        if width is not None:
            assert 1.6 <= width <= [1.6, 3.6, 5.4][source[0]+1]
        installed = source if points is None else source[:3] + [v for p in points for v in p]
        assert rows[tuple(installed)] == 1, source
        if points is not None:
            assert not rows[tuple(source)] and sh.LineString(points).is_simple
            for k, point in ((3, points[0]), (-2, points[-1])):
                a = source[k:k+2] if k > 0 else source[-2:]
                if a != point:
                    moved.append((a, point))
            # At the lake pavilion the service lane rounds the south end
            # of the building. Other shifts stay within one narrow alley.
            pavilion = source == [0, 0, 0, -3447, -390, -3432, -349, -3405, -359, -3402, -398]
            assert sh.LineString(points).hausdorff_distance(
                sh.LineString(np.reshape(source[3:], (-1, 2)))) < (14 if pavilion else 8)
    # The only shifted terminal leads to a facade, not an intersection.
    assert moved == [([2658, -5004], [2659.5, -5003.9])]
    nodes = Counter(p for row in rows for p in zip(row[3::2], row[4::2]))
    for a, point in moved:
        assert not nodes[tuple(a)] and nodes[tuple(point)] == 1
    print(sum(rows.values()), 'visual lanes,', len(edits), 'reviewed,', len(moved), 'moved terminal')


def check_lakeside(mesh):
    # A connected centreline can still be cut by the water clipper. Verify
    # actual triangles along the adjusted banks. The narrow walking path is
    # intentionally visible only in the near street mesh.
    edits = {tuple(row[3:7]): points for row, points, width in
             read(tools.parent/'src/island-passage-lanes.json') if points}
    foot = edits[-3437, -212, -3438, -232]
    paths = [sh.LineString(edits[key]) for key in
             ((-1369, -586, -1322, -413), (-3447, -390, -3432, -349))]
    for level, faces in mesh.items():
        triangles = sh.polygons(faces[:, :, [0, 2]])
        tree = sh.STRtree(triangles)
        lines = paths + [sh.LineString(foot[:18])] if level == 'near' else paths
        for line in lines:
            ids = tree.query(line, predicate='dwithin', distance=.02)
            cover = sh.union_all(triangles[ids]).buffer(.01)
            assert cover.covers(line), (level, line.difference(cover))


def check_cover(island):
    shade = runpy.run_path(str(tools/'prepare-island-shade.py'))
    u, v = shade['U'][1:3], shade['V'][1:3]
    x = shade['X'][1]+(np.arange(u[1]-u[0])+.5)*5
    z = shade['Z'][1]+(np.arange(v[1]-v[0])+.5)*5
    sh.prepare(island)
    land = sh.contains_xy(island, x[None, :], z[:, None])
    field = np.asarray(Image.open(geo.parent/'scenery/island-shade.webp'))
    assert field.shape == (4096, 4096, 3)
    r, cover, proximity = field[v[0]:v[1], u[0]:u[1]].transpose(2, 0, 1)
    assert r.min() > 0 and np.array_equal(land, cover != 0)
    assert np.count_nonzero(field[:, :, 1]) == land.sum()
    assert np.min(cover[land]) >= 36 and np.max(cover) == 252
    assert np.all(proximity[~land] == 0) and proximity.max() == 252
    print(int(land.sum()), 'land cells, no coverage gaps or off-island spill')


def audit(source, street_file):
    manifest = read(geo/'city-blocks/manifest.json')
    assert hashlib.sha256(source.read_bytes()).hexdigest() == manifest['sourceSHA256']
    mesh = alleys['triangles'](street_file)
    raw = read(source)['bodies']
    volumes = [row['volume'] for row in raw]
    cells = defaultdict(list)
    for i, b in enumerate(volumes):
        cell = '_'.join(str(math.floor(b[k] / manifest['cellMeters'])) for k in ('x', 'z'))
        cells[cell].append((i, raw[i]))
    island = sh.Polygon(read(geo/'islands.json')['xiamen']).buffer(0)
    check_paths()
    check_lakeside(mesh)
    check_cover(island)
    base = np.array([b.get('base', 0) for b in volumes])
    bottom = np.array([b['ground'][1]+base[i] if base[i] else b['ground'][0]-.65
                       for i, b in enumerate(volumes)])
    top = np.array([b['ground'][1]+b['height'] for b in volumes])
    assert np.all(top > bottom)
    shapes = np.empty(len(raw), dtype=object)
    for level in ('near', 'mid', 'far'):
        for tile in manifest['tiles']:
            group = cells[tile['id']]
            records = clearance['installed'](tile, level, group)
            for (i, _), shape in zip(group, records, strict=True):
                shapes[i] = shape
        if level == 'near':
            ids = np.flatnonzero(sh.contains(island, sh.centroid(shapes)))
            raised = ids[base[ids] > 0]
        i, j = ids[sh.STRtree(shapes[ids]).query(shapes[ids], predicate='intersects')]
        pairs = (i < j) & (np.minimum(top[i], top[j])-np.maximum(bottom[i], bottom[j]) > 1e-5)
        i, j = i[pairs], j[pairs]
        clash = sh.area(sh.intersection(shapes[i], shapes[j])) > 1e-6
        assert not clash.any(), (level, i[clash], j[clash])
        if level in mesh:
            # intersections() subtracts a metre from the input street
            # datum. Pass bottom+1 for the true underside of each span.
            conflicts = alleys['intersections'](shapes, raised, bottom+1, top, mesh[level])
            assert not conflicts, (level, list(conflicts))
            spans = np.array([i for i in raised if volumes[i].get('roof', {}).get('soffit')])
            assert len(spans) and not alleys['intersections'](shapes, spans, bottom+1-2.45, top, mesh[level])
        print(level, len(ids), 'volumes,', len(raised), 'elevated parts, no overlapping solids')
    print(manifest['revision'], 'passed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('streets', type=Path)
    args = parser.parse_args()
    audit(args.source, args.streets)
