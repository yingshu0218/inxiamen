"""Create the 2 m island material indices. See docs/acceptance/island-11.md.
python tools/prepare-island-parcels.py CITY_JSON AUTHORED_JSON Z17_DIRECTORY

No photographs or RGB measurements are displayed. Store two horizontal
neighbours in each byte, one pair of rows per lossless RG texel.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT / 'public/geo'
project = runpy.run_path(str(ROOT/'tools/audit-island-imagery.py'))['project']
WEST, NORTH = -6144, -9216
W, H = 6912, 7936


def walls(city, authored):
    bodies = (item['volume'] for item in json.loads(city.read_bytes())['bodies'])
    for manual, rows in ((False, bodies), (True, json.loads(authored.read_bytes()))):
        for volume in rows:
            if volume.get('base'):
                continue
            ring = np.array(volume['rings'][0], dtype=float)
            if len(ring) < 3:
                continue
            # The marinas and fishing basin register low hulls for the camera.
            # Do not align a land parcel to a moored vessel. Upper floors of
            # the waterfront houses remain eligible on both sides of the bay.
            if manual and volume['height'] < 4:
                east, south = ring.mean(axis=0)
                if (4900 < east < 5260 and -6400 < south < -5545 or
                        6330 < east < 6670 and 155 < south < 865 or
                        -4255 < east < -4220 and 4290 < south < 4335):
                    continue
            # Reduce the orientation modulo 90 degrees. Opposite walls
            # and adjoining sides of a rectilinear block vote together.
            x, z = (np.roll(ring, -1, axis=0) - ring).T
            vote = (np.hypot(x, z)**2 * np.exp(4j*np.arctan2(z, x))).sum()
            code = 4 + round(np.angle(vote)*4/np.pi) % 8
            yield sh.Polygon(ring, volume['rings'][1:]), code


def paving(city, authored):
    shape = H//2, W//2
    seed = rasterize(list(walls(city, authored)), out_shape=shape,
                     transform=from_origin(WEST, NORTH, 4, -4), all_touched=True, dtype='uint8')
    result = np.full(shape, 5, dtype=np.uint8)
    # Keep the orientation of nearby courts, leaving open land unaligned.
    for lo in range(0, shape[0], 256):
        start = max(0, lo-32)
        patch = seed[start:lo+288]
        distance, indices = distance_transform_edt(patch == 0, return_indices=True)
        selected = slice(lo-start, lo-start+256)
        result[lo:lo+256] = np.where(distance < 24, patch[tuple(indices)], 5)[selected]
    return result


def classify(cache, island, orientations):
    x = WEST+np.arange(W)*2+1
    z = NORTH+np.arange(H)*2+1
    # 4 real 1 m sample positions per cell, with a halo for the filters.
    u, v = project(WEST+np.arange(W*2)+.5, NORTH+np.arange(H*2)+.5)
    u, v = np.floor(u).astype(int), np.floor(v).astype(int)
    xcuts = [(i, np.flatnonzero(u//256 == i)) for i in np.unique(u//256)]
    result = np.zeros((H, W), np.uint8)
    used = set()
    sh.prepare(island)
    for row in range(0, H, 256):
        a, b = max(0, row-12), min(H, row+268)
        land = sh.contains_xy(island, x[None, :], z[a:b, None])
        bright = np.zeros_like(land, dtype='u1')
        plant = np.zeros_like(bright)
        ys = v[2*a:2*b]
        for j in np.unique(ys//256):
            r = np.flatnonzero(ys//256 == j)
            for i, c in xcuts:
                if not land[r[0]//2:r[-1]//2+1, c[0]//2:c[-1]//2+1].any():
                    continue
                path = cache/f'17-{i}-{j}.jpg'
                if not path.exists():
                    # A centre can straddle the shore of a water-only tile.
                    if sh.contains_xy(island, WEST+.5+c[None, :], NORTH+.5+2*a+r[:, None]).any():
                        raise FileNotFoundError(path)
                    continue
                used.add(path.name)
                with Image.open(path) as im:
                    assert im.size == (256, 256)
                    rgb = np.asarray(im.convert('RGB'))[np.ix_(ys[r] % 256, u[c] % 256)]
                red, green, blue = rgb.astype('i2').transpose(2, 0, 1)
                leaf = (green > 26) & (green-red > 1) & (green-blue > 5) & (2*green-red-blue > 14)
                soil = (red > 124) & (green > 100) & (red-green > 7) & (green-blue > 10) & (red-green < 40)
                for grid, mask in ((bright, soil), (plant, leaf)):
                    np.add.at(grid, (r[:, None]//2, c[None, :]//2), mask)
        green = gaussian_filter(plant.astype('f')*.25, .83)
        soil = gaussian_filter(bright.astype('f')*.25, 1.4)
        # Small, disconnected roof flecks must not become building-sized
        # islands of red soil. Prefer paving in ambiguous mixed cells.
        field = orientations[a//2:b//2].repeat(2, 0).repeat(2, 1)
        bare = (.82*soil+.045*bright > .50) & (green < .21)
        field[bare] = 3 - np.minimum(2, np.floor((soil[bare]-.32)*4)).astype('u1')
        leafy = .73*green+.0675*plant > .405
        field[leafy] = 12 + np.minimum(3, np.floor(green[leafy]*3.8)).astype('u1')
        field[~land] = 0
        assert np.all(field[land] > 0)
        result[row:row+256] = field[row-a:row+256-a]
    print('Z17 survey inputs', len(used), 'indices', np.bincount(result.ravel()))
    return result


def district_atlas():
    # One texture unit for both sRGB surveys leaves a sampler for the
    # integer material field on 16-unit WebGL2 hardware with shadows.
    atlas = Image.new('RGBA', (1408, 2048))
    for name, y, size in [('hubin', 32, (1080, 674)), ('wucun', 752, (1345, 1255))]:
        with Image.open(ROOT/f'public/scenery/{name}-ground.webp') as source:
            assert source.size == size
            data = np.asarray(source.convert('RGBA'))
            extended = np.pad(data, ((16, 16), (16, 16), (0, 0)), mode='edge')
            atlas.paste(Image.fromarray(extended), (16, y-16))
    atlas.save(GEO/'district-paving.webp', lossless=True, exact=True, method=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ['city', 'authored', 'cache']:
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    island = sh.Polygon(json.loads((GEO/'islands.json').read_bytes())['xiamen']).buffer(0)
    field = classify(args.cache, island, paving(args.city, args.authored))
    pair = (field[:, ::2] << 4) | field[:, 1::2]
    data = np.stack([pair[::2], pair[1::2], np.zeros_like(pair[::2])], axis=-1)
    dst = GEO/'island-parcels.webp'
    Image.fromarray(data).save(dst, lossless=True, method=5)
    with Image.open(dst) as image:
        assert np.array_equal(data, np.asarray(image))
    district_atlas()
    for file in [dst, GEO/'district-paving.webp']:
        print(file.name, file.stat().st_size, hashlib.sha256(file.read_bytes()).hexdigest())


if __name__ == '__main__':
    main()
