"""Check the actual static and courtyard stems against the model and paving.

Use the two exports consumed by prepare-island-shade.py. This tests the
centre of each trunk, not the silhouette of the view-dependent foliage.
"""
import argparse
import hashlib
from pathlib import Path
import runpy

import numpy as np
import shapely as sh

TOOLS = Path(__file__).resolve().parent
shade = runpy.run_path(str(TOOLS/'prepare-island-shade.py'))
alleys = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))
street_faces = alleys['clearance']['street_faces']
read, geo = shade['read'], shade['GEO']


def road_contacts(faces, points, floor, tip):
    # An average height can miss a tree under one end of a sloping ramp.
    # Intersect in plan, then interpolate the road at that exact position.
    polygons = sh.polygons(faces[:, :, [0, 2]])
    valid = sh.area(polygons) > 1e-8
    i, j = sh.STRtree(polygons[valid]).query(points, predicate='intersects')
    if not len(i):
        return i
    x, y, z = faces[valid][j].astype(float).transpose(2, 0, 1)
    basis = np.stack((x, z, np.ones_like(x)), axis=2)
    plane = np.linalg.solve(basis, y[:, :, None])[:, :, 0]
    level = plane[:, 2] + np.sum(plane[:, :2] * sh.get_coordinates(points[i]), axis=1)
    return i[(level > floor[i]-2) & (level < tip[i])]


def audit(city, stems):
    assert hashlib.sha256(city.read_bytes()).hexdigest() == read(geo/'city-blocks/manifest.json')['sourceSHA256']
    island = sh.Polygon(read(geo/'islands.json')['xiamen']).buffer(0)
    sh.prepare(island)
    trees = shade['island_stems'](stems, island).astype(float)
    print(len(trees), 'island stems')
    assert len(trees) > 0 and np.all(trees[:, 3] > 0)
    points = sh.points(trees[:, [0, 2]])
    floor = trees[:, 1]
    tip = floor + 1.05*trees[:, 3]
    buildings = [b['volume'] for b in read(city)['bodies']]
    walls = sh.STRtree([alleys['clearance']['footprint'](b['rings']) for b in buildings])
    low = np.array([b['ground'][0] + (b.get('base') or 0) for b in buildings])
    top = np.array([b['ground'][-1] + b['height'] for b in buildings])
    i, j = walls.query(points, predicate='intersects')
    problem = (low[j] > floor[i]-2) & (low[j] < tip[i]) & (top[j] > floor[i])
    clashes = {'building': i[problem]}
    for layer, faces in alleys['street_mesh'](TOOLS.parent).items():
        clashes[layer] = road_contacts(faces, points, floor, tip)
    for layer in ['drive', 'service', 'shoulder']:
        clashes[layer] = road_contacts(street_faces(layer), points, floor, tip)
    for layer, rows in clashes.items():
        print(layer, len(np.unique(rows)), 'stems in contact')
    ids = np.unique(np.concatenate(list(clashes.values())))
    if len(ids):
        print('first contacts (x, y, z, size)', trees[ids[:10], :4].tolist())
        raise SystemExit(f'{len(ids)} stems require review')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('stems', type=Path)
    args = parser.parse_args()
    audit(args.city, args.stems)
