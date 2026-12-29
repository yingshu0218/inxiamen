"""Recover sub-cell relief supported by the original Copernicus GLO-30 tile.

Use check-island-footprints.mjs --city-block-source=... --authored-bodies=...
and export-island-alleys.mjs for the three scene exports. Inputs, including
the checksum and the vertical datum, follow prepare-xiamen-relief.py.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess

import numpy as np
from PIL import Image
import rasterio
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import shapely as sh

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
BASE = runpy.run_path(str(TOOLS/'prepare-xiamen-relief.py'))
ALLEYS = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))
read, GEO = ALLEYS['read'], ALLEYS['geo']


def reserves(city, authored, streets):
    assert hashlib.sha256(city.read_bytes()).hexdigest() == read(GEO/'city-blocks/manifest.json')['sourceSHA256']
    objects = read(authored) + [body['volume'] for body in read(city)['bodies']]
    yield 'walls', [sh.Polygon(b['rings'][0]).buffer(0) for b in objects], 12
    # Include the final park trail alignments and all finer ground patches.
    areas = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
        import {createServer} from 'vite';
        const vite=await createServer({configFile:false,logLevel:'error',
          server:{ws:false,middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
        const load=id=>vite.ssrLoadModule('/src/'+id+'.js');
        const {tracks}=await load('parks/linhai/layout');
        const {yunhaiTracks}=await load('parks/yunhai/layout');
        const {refineShoreTerrain}=await load('shore-grading');
        const {mazeWater}=await load('parks/layout');
        const {readLakes}=await load('inland-water');
        const {elevationField}=await load('geography');
        await vite.close();
        import water from './public/geo/inland-water.json' with {type:'json'};
        const {lakes}=readLakes([...water.water,mazeWater]);
        const patches=refineShoreTerrain(lakes,()=>100,()=>50,elevationField);
        console.log(JSON.stringify({paths:[...tracks,...yunhaiTracks].map(t=>t.points),
            bounds:patches.map(({grid:g})=>[g.xmin,g.zmin,g.xmax,g.zmax])}));
    """], cwd=ROOT))
    yield 'parks', [sh.LineString(path) for path in areas['paths']], 16
    yield 'patches', [sh.box(*box) for box in areas['bounds']], 1
    lakes = read(GEO/'inland-water.json')['water']
    yield 'water', [sh.Polygon(np.reshape(b['rings'][0], (-1, 2))).buffer(0) for b in lakes], 48
    for layer, faces in ALLEYS['triangles'](streets).items():
        yield layer, sh.polygons(faces[:, :, [0, 2]]), 10
    for layer in ('drive', 'service', 'shoulder'):
        faces = ALLEYS['clearance']['street_faces'](layer)
        yield layer, sh.polygons(faces[:, :, [0, 2]]), 10


def clear(x, z, exports, radius):
    # A circumscribed disc protects the whole cell, including its corners.
    active = np.ones(x.shape, dtype=bool)
    points = sh.points(x, z)
    radii = np.broadcast_to(radius, x.shape)
    for name, polygons, buffer in reserves(*exports):
        ids = np.flatnonzero(active)
        hit, _ = sh.STRtree(polygons).query(points[ids], predicate='dwithin', distance=radii[ids]+buffer)
        active[ids[hit]] = False
        print(name, len(polygons), 'remaining', active.sum())
    return active


def centers(source, x, z):
    # Same point-pixel convention, clipped cubic and linear mix as the base.
    with rasterio.open(source) as src:
        tile = src.read(1)
        u, v = ~src.transform * (118.125+x/101220, 24.48-z/111100)
    u, v = u-.5, v-.5
    i, j = u.astype(int), v.astype(int)
    support = np.array([tile[j, i], tile[j+1, i], tile[j, i+1], tile[j+1, i+1]])
    cubic = np.clip(map_coordinates(tile, [v, u], order=3), support.min(0), support.max(0))
    return .68*cubic + .32*map_coordinates(tile, [v, u], order=1)


def understorey(i, j, plants, out):
    # Reconstruct a lower layer inside approved cells only. These are sample
    # points from classified cover, not a census of individual tree crowns.
    stems = np.vstack([np.fromfile(path, '<i2').reshape((-1, 3))[:, :2]
                       for path in (ROOT/'public/scenery/canopies.bin', GEO/'hill-canopies-d8347b039aa8.bin')])
    rng = np.random.default_rng(3501)
    n = len(i)
    order = np.argsort(rng.random((n, 25)), axis=1)
    dx, dz = order % 5, order // 5
    x = i[:, None]*25-6250+dx*5+rng.integers(1, 5, size=order.shape)
    z = j[:, None]*25-9150+dz*5+rng.integers(1, 5, size=order.shape)
    height = rng.integers(51, 101, size=order.shape)
    kind = rng.integers(0, 4, size=order.shape)+8*(rng.random(order.shape) < .68)
    cover = plants[j[:, None]*5+dz, i[:, None]*5+dx]
    gap = cKDTree(stems).query(np.stack([x, z], axis=2))[0]
    valid = (gap > 7) & (cover >= 232) & (np.cumsum(cover >= 232, axis=1) <= 7)
    candidates = np.stack((x, z, kind*256+height), axis=2)[valid]
    # Greedy thinning spans cell boundaries. Do not form a regular grid.
    keep = np.ones(len(candidates), dtype=bool)
    tree = cKDTree(candidates[:, :2])
    for k, neighbors in enumerate(tree.query_ball_tree(tree, r=8.5)):
        if keep[k]:
            keep[neighbors] = False
            keep[k] = True
    candidates[keep].astype('<i2').tofile(out)
    print('understorey', keep.sum(), BASE['digest'](out))


def prepare(source, exports, out, canopy):
    meta = read(GEO/'xiamen-relief.json')
    assert BASE['digest'](GEO/meta['file']) == meta['sha256']
    h = np.fromfile(GEO/meta['file'], '<i2').reshape((627, 561))*.1
    # 5 m classified vegetation, stored independently of contact shadows.
    plants = np.asarray(Image.open(ROOT/'public/scenery/island-shade.webp'))[440:3570, 690:3490, 1]
    forest = (plants > 176).reshape(626, 5, 560, 5).mean((1, 3))
    j, i = np.nonzero((h[:-1, :-1] > 45) & (forest >= .72))
    x, z = -6250 + 25*i+12.5, -9150 + 25*j+12.5
    island = sh.Polygon(read(GEO/'islands.json')['xiamen']).buffer(0)
    active = sh.contains_xy(island.buffer(-160), x, z)
    active &= clear(x, z, exports, 18)
    x, z, j, i = (v[active] for v in (x, z, j, i))
    # Do not bring back roof heights or punch new extrema through local peaks.
    # Limit the departure from the four-corner mean as well as the old diagonal.
    samples = np.array([h[j, i], h[j, i+1], h[j+1, i], h[j+1, i+1]])
    mean = samples.mean(0)
    diagonal = (samples[1]+samples[2])*.5
    target = centers(source, x, z)
    spread = samples.max(0)-samples.min(0)
    limit = np.minimum(.19*spread, 1.65)
    estimate = np.clip(target, mean-limit, mean+limit)
    estimate = np.clip(estimate, samples.min(0), samples.max(0))
    correction = np.trunc(np.clip(estimate-diagonal, -2.5, 2.5)*20).astype(int)
    use = (np.abs(correction) >= 3) & (np.abs(target-mean) < 3.5) & (spread > 2.5)
    use &= np.abs(target-diagonal) > np.abs(target-diagonal-correction/20)
    # Low 24 bits address the NW vertex. Top byte is signed in 5 cm units.
    packed = (j*561 + i) | ((correction & 255) << 24)
    out.write_bytes(packed[use].astype('<u4').tobytes())
    for name, field in [('before', diagonal), ('after', diagonal+correction/20)]:
        print(name, 'MAE to resampled DSM', abs(field-target)[use].mean())
    print('cells', use.sum(), 'up', (use & (correction > 0)).sum(), 'down', (use & (correction < 0)).sum())
    print('mean absolute displacement', np.abs(correction[use]/20).mean())
    print('SHA256', BASE['digest'](out))
    if canopy:
        understorey(i[use], j[use], plants, canopy)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('source', 'city', 'authored', 'streets', 'out'):
        parser.add_argument(key, type=Path)
    parser.add_argument('--canopy', type=Path)
    args = parser.parse_args()
    prepare(BASE['get_source'](args.source, None), (args.city, args.authored, args.streets), args.out, args.canopy)
