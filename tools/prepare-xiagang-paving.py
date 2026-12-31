"""Clip the surveyed courts to the existing terrain faces before loading the scene.

Run from the project root with Shapely 2.1+ and NumPy. Keep the continuous
coordinates for review and encode only planar geometry. Heights always come
from the same runtime ground sampler as the neighbouring streets.
"""
import json
import math
import runpy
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


def median_caps(coords, indices, tie_points):
    """Fit the separator to the two packed shoulders on Siming South Road."""
    street_faces = runpy.run_path(str(SOURCE.parents[1] / 'audit-island-clearance.py'))['street_faces']
    road = street_faces('shoulder').astype(float)
    xy = np.cumsum(np.reshape(coords, (-1, 2)), axis=0) / 100
    faces = np.reshape(indices, (-1, 3))
    triangles = road[:, :, [0, 2]]
    mask = ((triangles.min(axis=1) < xy.max(axis=0) + 10) &
            (triangles.max(axis=1) > xy.min(axis=0) - 10)).all(axis=1)
    road = road[mask]
    footprint = sh.polygons(triangles[mask])
    tree = sh.STRtree(footprint)

    def height(tris, point):
        a, b, c = tris.transpose(1, 0, 2)
        n = np.cross(b - a, c - a)
        return a[:, 1] - np.sum((point - a[:, [0, 2]]) * n[:, [0, 2]], axis=1) / n[:, 1]

    points = sh.points(xy)
    nearest = tree.nearest(points)
    projected = sh.get_coordinates(sh.shortest_line(points, footprint[nearest]))[1::2]
    caps = height(road[nearest], projected)
    tiles = sh.polygons(xy[faces])
    i, j = tree.query(tiles, predicate='intersects')
    cross = sh.intersection(tiles[i], footprint[j])
    points, idx = sh.get_coordinates(cross, return_index=True)
    corners = faces[i[idx]]
    shoulder = height(road[j[idx]], points)

    def ceiling(y):
        sheet = np.column_stack([xy[:, 0], y, xy[:, 1]])
        return height(sheet[corners], points)

    # The shoulder and DEM use different diagonals. For each overlap
    # the maximum difference between their planes occurs at a corner.
    # Lower all three contributing vertices and leave 12 mm of clearance.
    shift = np.zeros(len(xy))
    np.maximum.at(shift, corners, (ceiling(caps) - shoulder)[:, None])
    limit = np.floor((caps - shift - .012) * 1000).astype(int)
    # At the steepest diagonal the shoulder skims the DEM. Tie three
    # points to the local section so neither edge cuts into the other.
    for x, z, y in tie_points:
        vertex, = np.flatnonzero((xy == [x, z]).all(axis=1))
        limit[vertex] = round(y * 1000)
    assert np.max(ceiling(limit / 1000) - shoulder) < -.0079
    return limit.tolist()


def prepare_minzu():
    plan = json.loads((SOURCE.parent / 'minzu-courts.json').read_bytes())
    layers = {}
    for key, areas in plan['paving'].items():
        coords, indices = mesh(areas)
        # Adjacent paving triangles usually reference neighbouring vertices.
        # Delta indices keep the long kerb strips in one module per material.
        layers[key] = [coords, np.diff(indices, prepend=0).tolist()]
        if key == 'median':
            layers[key].append(median_caps(coords, indices, plan['medianTiePoints']))
        print('minzu', key, len(coords)//2, 'vertices', len(indices)//3, 'triangles')
    def save(name, data):
        text = json.dumps(data, separators=(',', ':')) + '\n'
        OUTPUT.with_name('minzu-' + name + '.json').write_text(text)

    for key in ['tile', 'edge', 'lawn']:
        save(key, layers.pop(key))
    save('courts', dict(paving=layers, trees=plan['trees'], fixtures=plan['fixtures'], stairs=plan['stairs']))


if __name__ == '__main__':
    prepare_minzu()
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
