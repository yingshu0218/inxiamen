"""Build the shared terrain contact, cover and apron fields.

python tools/prepare-island-shade.py CITY_JSON STEM_BIN OUTPUT ALLEY_BIN CACHE
Use the installed streets from export-island-alleys.mjs and the Z17 cache
from audit-island-imagery.py.

Use the city export from check-island-footprints and the Float32 x/y/z,
size/form/shade stream from export-island-groves.mjs. The original bay
field still supplies all territory beyond the island.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import gaussian_filter, map_coordinates
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT / 'public/geo'
SCENERY = ROOT / 'public/scenery'
SIZE = 4096
# Same knots as islandShadeUV. Interior samples are 5 m. The approaches
# have lower density, and both sides of a knot sample the same field.
X, U = [-19000, -6500, 7860, 19000], [0, 640, 3512, SIZE]
Z, V = [-16000, -9150, 6650, 16000], [0, 440, 3600, SIZE]


def read(path):
    return json.loads(path.read_bytes())


def court_stems():
    catalog = read(ROOT/'src/streaming/court-base.json')
    for name in catalog['files'].values():
        data = gzip.decompress((GEO/'court-mesh'/name).read_bytes())
        n = int.from_bytes(data[:4], 'little')
        header = json.loads(data[4:4+n])
        assert header['version'] == 2
        count = header['trees']
        if count:
            raw = np.frombuffer(data, '<f4', count*6, len(data)-count*24)
            yield raw.reshape((2, count, 3)).transpose(1, 0, 2).reshape(-1, 6)


def island_stems(path, island):
    data = np.vstack((np.fromfile(path, '<f4').reshape(-1, 6), *court_stems()))
    assert np.isfinite(data).all()
    return data[sh.contains_xy(island, data[:, 0], data[:, 2])]


def base_field():
    old = np.asarray(Image.open(SCENERY/'city-occlusion.webp').convert('L'))
    centres = np.arange(SIZE) + .5
    px = (np.interp(centres, U, X)-X[0])*old.shape[1]/(X[-1]-X[0])-.5
    pz = (np.interp(centres, V, Z)-Z[0])*old.shape[0]/(Z[-1]-Z[0])-.5
    return map_coordinates(old, np.meshgrid(pz, px, indexing='ij'), order=1, mode='nearest')


def prepare(city, stems, out, streets, cache, authored=None):
    from island_cover import ground_channels
    assert hashlib.sha256(city.read_bytes()).hexdigest() == read(GEO/'city-blocks/manifest.json')['sourceSHA256']
    island = sh.Polygon(read(GEO/'islands.json')['xiamen']).buffer(0)
    sh.prepare(island)
    trees = island_stems(stems, island)
    buildings = []
    for item in read(city)['bodies']:
        body = item['volume']
        rings = body['rings']
        if body.get('base', 0) > 0:
            continue
        shape = sh.Polygon(rings[0], rings[1:])
        if sh.contains(island, shape.centroid):
            buildings.append((shape, min(172, 108+int(body['height']*.92))))
    # Hand-built houses replace the ordinary volumes on the inner harbour.
    # Use the actual walls, excluding the moored boats, rail and bridge decks.
    if authored:
        for body in read(authored):
            rings = body['rings']
            shape = sh.Polygon(rings[0], rings[1:])
            x, z = shape.centroid.coords[0]
            if (-4510 < x < -4145 and 4090 < z < 4510 and body['height'] > 5 and
                    body['terrain'] > 1 and shape.area >= 15 and shape.is_valid):
                buildings.append((shape, min(172, 108+int((body['height']-body['terrain'])*.92))))
    # Supersample before blurring. A narrow passage should retain light
    # between two distinct walls even when both lie in the same 5 m cell.
    h, w = V[2]-V[1], U[2]-U[1]
    transform = from_origin(X[1], Z[1], 2.5, -2.5)
    mass = rasterize(buildings, out_shape=(2*h, 2*w), transform=transform, dtype='uint8')
    mass = mass.reshape(h, 2, w, 2).mean(axis=(1, 3), dtype=np.float32)
    shade = .88*gaussian_filter(mass, .61) + .32*gaussian_filter(mass, 1.68)
    # Bilinear splats conserve energy as stems cross texel boundaries.
    for large in (False, True):
        x, _, z, size, _, _ = trees[(trees[:, 3]>10) == large].T
        u = (x-X[1])/5-.5
        v = (z-Z[1])/5-.5
        cover = np.zeros_like(mass)
        for i in (0, 1):
            for j in (0, 1):
                a, b = u.astype(int)+i, v.astype(int)+j
                weight = (1-np.abs(u-a))*(1-np.abs(v-b))
                np.add.at(cover, (b, a), weight*np.minimum(25, size)**2)
        shade += np.minimum(96, gaussian_filter(cover, 1.03 if large else .60)*1.88)
    # Ground contact below exposed granite. Use the same oriented axes as
    # the surveyed patches, with a soft edge under the buried lower rim.
    for group in read(ROOT/'src/island-outcrops.json'):
        for x, z, rx, rz, degrees in group:
            u, v = (x-X[1])/5-.5, (z-Z[1])/5-.5
            oy, ox = np.mgrid[int(v)-6:int(v)+7, int(u)-6:int(u)+7]
            c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
            a = 5*((ox-u)*c+(oy-v)*s)/(rx+1)
            b = 5*((oy-v)*c-(ox-u)*s)/(rz+1)
            shade[oy, ox] += 118*np.exp(-.73*(a*a+b*b))
    field = base_field()
    region = field[V[1]:V[2], U[1]:U[2]]
    area = rasterize([(island.buffer(6), 1)], out_shape=(h,w),
                     transform=from_origin(X[1], Z[1], 5, -5), dtype='uint8')
    mix = gaussian_filter(area.astype(np.float32), .8)
    region[:] = np.rint(region*(1-mix) + (255-np.minimum(173, shade))*mix)
    x = X[1]+(np.arange(w)+.5)*5
    z = Z[1]+(np.arange(h)+.5)*5
    cover, edge = ground_channels(cache, streets, island, x, z, buildings)
    packed = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
    packed[:, :, 0] = field
    region = packed[V[1]:V[2], U[1]:U[2]]
    region[:, :, 1], region[:, :, 2] = cover, edge
    # Chroma subsampling would leak the coverage classes into occlusion.
    Image.fromarray(packed).save(out, lossless=True, method=4)
    print(len(buildings), 'buildings', len(trees), 'tree samples', out.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('stems', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('streets', type=Path)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--authored', type=Path, help='Include Shapowei landmark footprints')
    args = parser.parse_args()
    prepare(args.city, args.stems, args.output, args.streets, args.cache, args.authored)
