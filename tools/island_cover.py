"""Island ground cover classes and distance from building or street edges.

Input is the same local 17-column-row.jpg GIS cache used by the footprint
audit. Retain class fractions only. No imagery, brightness or shadows go
into the scene. Cell centres are in local metres, north to south.
"""
from pathlib import Path
import runpy

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter
import shapely as sh

TOOLS = Path(__file__).parent
project = runpy.run_path(str(TOOLS/'audit-island-imagery.py'))['project']
alleys = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))


def fractions(cache, island, x, z):
    # A 4 x 4 survey in each 5 m cell. Use the same coordinates on either
    # side of a source tile boundary. A missing land sample is an error.
    def axis(centres):
        return (centres[:, None] + np.array([-1.875, -.625, .625, 1.875])).ravel()

    u, v = project(axis(x), axis(z))
    u, v = np.floor(u).astype(int), np.floor(v).astype(int)
    green = np.zeros((len(z), len(x)), np.uint8)
    earth = np.zeros_like(green)
    land = sh.contains_xy(island, x[None, :], z[:, None])
    missing = 0
    for j in np.unique(v//256):
        y = np.flatnonzero(v//256 == j)
        for i in np.unique(u//256):
            a = np.flatnonzero(u//256 == i)
            valid = land[np.ix_(y//4, a//4)]
            if not valid.any():
                continue
            path = cache/f'17-{i}-{j}.jpg'
            if not path.is_file():
                # At the coast a sub-sample can fall in an all-water tile.
                if sh.contains_xy(island, axis(x)[a][None, :], axis(z)[y][:, None]).any():
                    raise FileNotFoundError(path)
                missing += 1
                continue
            with Image.open(path) as tile:
                assert tile.size == (256, 256)
                samples = np.asarray(tile.convert('RGB'))[np.ix_(v[y] % 256, u[a] % 256)]
            r, g, b = samples.astype(np.int16).transpose(2, 0, 1)
            plants = (g-r > 1) & (g-b > 5) & (2*g-r-b > 14) & (g > 26)
            # Reject roof tiles, shadows, water and nearly neutral concrete.
            bare = (r > 124) & (g > 100) & (r-g > 7) & (g-b > 10) & (r-g < 40)
            for values, test in ((green, plants), (earth, bare)):
                np.add.at(values, (y[:, None]//4, a[None, :]//4), test & valid)
    print(int(land.sum()), 'land cells,', missing, 'water-only tiles skipped')
    return land, green.astype('f')/16, earth.astype('f')/16


def street_distance(path, west, north, shape, walls):
    # Rasterise real triangles, including all turning noses. Subsample a
    # 1.25 m grid so a 1.6 m path cannot vanish between 5 m cell centres.
    h, w = shape
    transform = from_origin(west, north, 1.25, -1.25)
    raster = np.zeros((h*4, w*4), np.uint8)
    for faces in (alleys['triangles'](path)['near'], alleys['clearance']['street_faces']('drive'),
                  alleys['clearance']['street_faces']('service')):
        for start in range(0, len(faces), 30000):
            triangles = sh.polygons(faces[start:start+30000, :, [0, 2]])
            valid = triangles[sh.area(triangles) > 1e-8]
            if len(valid):
                rasterize(valid, out=raster, transform=transform, default_value=1)
    rasterize(walls, out=raster, transform=transform, default_value=1)
    # Downsample the distance, not a binary coverage gate. The field
    # continues across district seams, even for an unloaded street cell.
    total = np.zeros((h, w), np.float32)
    for start in range(0, h, 120):
        end = min(start+120, h)
        a, b = max(0, start-7), min(h, end+7)
        dist = distance_transform_edt(raster[a*4:b*4] == 0)*1.25
        total[start:end] = dist.reshape(b-a, 4, w, 4).mean(axis=(1, 3))[start-a:end-a]
    return total


def ground_channels(cache, streets, island, x, z, buildings):
    shape = (len(z), len(x))
    land, leaves, soil = fractions(cache, island, x, z)
    distance = street_distance(streets, x[0]-2.5, z[0]-2.5, shape, [p for p, _ in buildings])
    # Temper isolated pixels, retaining actual belts of roadside planting.
    plants = np.clip((.7*leaves + .3*gaussian_filter(leaves, .85) - .10)*1.65, 0, 1)
    earth = np.clip((.45*soil + .55*gaussian_filter(soil, 1.6) - .30)*2, 0, 1)
    earth *= np.clip((distance - 2)/9, 0, 1)*(1-plants)
    proximity = np.maximum(0, 1-distance/24)
    # Quantise at bake time for lossless packing. Zero is outside the island.
    context = np.rint(24+39*plants-15*earth)*4
    edges = np.rint(proximity*63)*4
    print(int((land & (plants > .5)).sum()), 'planted,',
          int((land & (earth > .5)).sum()), 'earthen,',
          int((land & (distance < 7)).sum()), 'near buildings and roads')
    return np.where(land, context, 0).astype('uint8'), np.where(land, edges, 0).astype('uint8')
