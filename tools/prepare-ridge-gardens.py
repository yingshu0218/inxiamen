"""Extract representative groups of low planting from the island material grid.

Place only among closely spaced surveyed houses. Runtime water, trail, road,
roof and stadium checks in addGroves are still authoritative. Individual stem
positions, heights and atlas variants are illustrative.
"""
from pathlib import Path
import json
import math

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT/'public/geo'


def prepare():
    # Interleave the two rows before decoding horizontal pairs.
    atlas = np.asarray(Image.open(GEO/'island-parcels.webp'))
    x0, z0 = 2096, 2064
    col, row = (x0+6144)//4, (z0+9216)//4
    pairs = atlas[row:row+224, col:col+344, :2].transpose(0, 2, 1).reshape(-1, 344)
    field = np.stack((pairs >> 4, pairs & 15), axis=-1).reshape(len(pairs), -1)
    lawn = np.clip((field.astype('f')-11)*.25, 0., 1.)
    rng = np.random.default_rng(3703)
    cover = gaussian_filter(lawn, 1.3)
    peaks = cover*.64 + rng.random(lawn.shape)*.36
    iz, ix = np.where((peaks == maximum_filter(peaks, 3)) & (cover > .45) & (lawn >= .75))
    points = np.stack([x0+ix*2+1, z0+iz*2+1], axis=1)

    houses = json.loads((ROOT/'src/ordinary-surveys/xm-037-ridge.json').read_bytes())['buildings']
    centres = [np.mean(h['rings'][0], axis=0) for h in houses]
    house_dist = cKDTree(centres).query(points, k=2)[0]
    sources = [ROOT/'public/scenery/canopies.bin', GEO/'hill-canopies-d8347b039aa8.bin',
               GEO/'understorey-f11066b92fc1.bin', GEO/'lake-canopies.bin']
    trees = np.concatenate([np.fromfile(f, '<i2').reshape(-1, 3)[:, :2] for f in sources])
    d = cKDTree(trees).query(points)[0]

    positions, planted = [], {}
    for i in np.argsort(-peaks[iz, ix]):
        if d[i] < 5.5 or house_dist[i, 1] > 54 or house_dist[i, 0] > 36:
            continue
        x, z = map(int, points[i])
        a, b = x//8, z//8
        radius = 5.6 if house_dist[i, 0] < 18 else 7.4
        if any(math.hypot(xx-x, zz-z) < radius for r in range(a-1, a+2)
               for s in range(b-1, b+2) for xx, zz in planted.get((r, s), ())):
            continue
        shrub = house_dist[i, 0] < 12 or cover[iz[i], ix[i]] < .62
        variant = int(rng.integers(4)) + (8 if shrub else 0)
        height = rng.uniform(2.7, 4.2) if shrub else rng.uniform(5.4, 10.3)
        positions.append((x, z, (variant << 8) | round(8*height)))
        planted.setdefault((a, b), []).append((x, z))
    np.asarray(positions, '<i2').tofile(GEO/'ridge-gardens.bin')
    print(len(positions), 'garden candidates')


if __name__ == '__main__':
    prepare()
