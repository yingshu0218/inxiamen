"""Check the Jiafu drives and the clear space beneath the Gaoqi canopies.

Use the actual near and middle road triangles. A roof polygon above a
drive is expected here. The column footings must stay off both surfaces.
"""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as sh

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
alleys = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))
read = alleys['read']


def road_records():
    directory = ROOT/'public/geo/street-stream'
    for tile in read(directory/'manifest.json')['tiles']:
        data = gzip.decompress((directory/tile['file']).read_bytes())
        assert hashlib.sha256(data).hexdigest()[:12] in tile['file']
        yield from json.loads(data)


def footings(building):
    # Match openCanopy in city-volume-mesh.js. For middle distance use the
    # full-size footings as a conservative envelope of the slimmer shafts.
    a, end, _, side = np.asarray(building['rings'][0])
    axis, edge = end-a, side-a
    assert abs(axis @ edge) < .003 * np.linalg.norm(axis)*np.linalg.norm(edge)
    along = .34*axis/np.linalg.norm(axis)
    across = np.array([-along[1], along[0]])
    square = np.array([-along-across, along-across, along+across, across-along])
    for u in np.linspace(.02, .98, building['roof']['openBays']+1):
        for v in [.095, .905]:
            yield sh.Polygon(a + axis*u + edge*v + square)


def local_surface(faces):
    x, z = faces[:, :, 0], faces[:, :, 2]
    hit = ((x.min(1) < -1240) & (x.max(1) > -2040)
           & (z.min(1) < -7910) & (z.max(1) > -8420))
    triangles = sh.polygons(faces[hit][:, :, [0, 2]])
    return sh.union_all(triangles[sh.area(triangles) > 1e-8])


def audit(packets):
    survey = read(ROOT/'src/ordinary-surveys/xm-031-jiafu.json')['buildings']
    roofs = [b for b in survey if b.get('roof', {}).get('openBays')]
    feet = [p for b in roofs for p in footings(b)]
    assert len(roofs) == 4 and len(feet) == 80
    for b in roofs:
        assert b['base'] > 0 and b['height'] > b['base']
        assert sh.contains(sh.Polygon(b['rings'][0]), list(footings(b))).all()

    paths = read(ROOT/'src/jiafu-lanes.json')
    assert Counter(r[0] for r in paths) == {-1: 7, 0: 4}
    records = list(road_records())
    assert all(records.count(r) == 1 for r in paths)
    lines = np.array([sh.LineString(np.reshape(r[3:], (-1, 2))) for r in paths])
    existing = np.array([sh.LineString(np.reshape(r[3:], (-1, 2)))
                         for r in records if r not in paths])
    tree = sh.STRtree(existing)
    assert sh.is_simple(lines).all()
    for i, line in enumerate(lines):
        others = tree.geometries[tree.query(line)]
        assert sh.length(sh.intersection(line, others)).sum() < .001
        assert sh.length(sh.intersection(line, lines[:i])).sum() < .001

    for level in ['near', 'mid']:
        pavement = local_surface(packets[level])
        gap = sh.distance(feet, pavement).min()
        assert gap > .3, (level, gap)
        active = lines if level == 'near' else lines[[r[0] >= 0 for r in paths]]
        network = sh.get_parts(pavement.buffer(.005))
        assert any(sh.covers(part, active).all() for part in network), level
        print(level, len(active), 'connected lines, metres', round(sh.length(active).sum(), 2),
              'minimum footing clearance', round(gap, 3))


if __name__ == '__main__':
    audit(alleys['street_mesh'](ROOT))
