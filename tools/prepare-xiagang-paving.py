"""Clip the surveyed courts to the existing terrain faces before loading the scene.

Run from the project root with Shapely 2.1+ and NumPy. Keep the continuous
coordinates for review and encode only planar geometry. Heights always come
from the same runtime ground sampler as the neighbouring streets.
"""
import json
import math
from pathlib import Path

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/data/xiagang-courts.json'
OUTPUT = ROOT / 'src/xiagang-courts.json'

# Aligned to 25 m parent cells. The small terrace north of Siming South Road
# has 2.5 m cuts. All other refinements in the survey use the 5 m shore mesh.
CAMPUS = sh.box(-4000, 3475, -3825, 3700)
SHORE = sh.box(-5050, 3250, -4025, 4575)


def triangles_in_grid(shape, step):
    if shape.is_empty:
        return
    xmin, zmin, xmax, zmax = shape.bounds
    x = np.arange(math.floor(xmin / step) * step, xmax, step)
    z = np.arange(math.floor(zmin / step) * step, zmax, step)
    grid = np.stack(np.meshgrid(x, z), axis=-1).reshape((-1, 1, 2))
    corners = grid + np.array([[0, 0], [0, step], [step, 0], [step, step]])
    faces = sh.polygons(corners[:, [[0, 1, 2], [1, 3, 2]]].reshape((-1, 3, 2)))
    sh.prepare(shape)
    pieces = sh.intersection(faces[sh.intersects(shape, faces)], shape)
    pieces = pieces[sh.area(pieces) > .00001]
    tris = sh.get_parts(sh.constrained_delaunay_triangles(pieces))
    if len(tris):
        yield from sh.get_coordinates(tris).reshape(-1, 4, 2)[:, :3]


def mesh(areas):
    vertices, indices = {}, []
    expected = 0
    for outer, *holes in areas:
        area = sh.Polygon(outer, holes).buffer(0)
        expected += area.area
        for section, step in [(CAMPUS, 2.5), (SHORE, 5)]:
            if area.intersects(section):
                append_faces(area.intersection(section), step, vertices, indices)
                area = area.difference(section)
        if not area.is_empty:
            append_faces(area, 25, vertices, indices)
    coords = np.array(list(vertices))
    a, b, c = coords[np.array(indices)].reshape(-1, 3, 2).transpose(1, 0, 2)
    double_area = (b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0]) - (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])
    assert double_area.min() > 0 and abs(double_area.sum()/20000 - expected) < expected*.003
    # Delta encoding keeps short local steps small. Units are centimetres.
    deltas = np.diff(coords, axis=0, prepend=[[0, 0]])
    return [deltas.ravel().tolist(), indices]


def append_faces(area, step, vertices, indices):
    for triangle in triangles_in_grid(area, step):
        a, b, c = np.rint(triangle * 100).astype(np.int64).tolist()
        cross = (b[1]-a[1])*(c[0]-a[0]) - (b[0]-a[0])*(c[1]-a[1])
        if cross:
            for point in [a, b, c] if cross > 0 else [a, c, b]:
                indices.append(vertices.setdefault(tuple(point), len(vertices)))


if __name__ == '__main__':
    plan = json.loads(SOURCE.read_bytes())
    layers = {}
    for key, areas in plan['paving'].items():
        layers[key] = mesh(areas)
        print(key, len(layers[key][0]) // 2, 'vertices', len(layers[key][1]) // 3, 'triangles')
    # Keep each individual lazy survey module below the build chunk limit.
    for key in ['tile', 'edge']:
        file = OUTPUT.with_name('xiagang-' + key + '.json')
        file.write_text(json.dumps(layers.pop(key), separators=(',', ':')) + '\n')
    data = dict(paving=layers, trees=plan['trees'], sidewalks=plan['paving']['side'])
    OUTPUT.write_text(json.dumps(data, separators=(',', ':')) + '\n')
