"""Audit every island sample and every road-bounded component inside 256 m windows.

python tools/audit-island-parcels.py CITY AUTHORED STREETS LINKS OUT
Use the city and authored JSON exports from check-island-footprints.mjs,
the binary from export-island-alleys.mjs and the optional JSON output of
check-island-links.mjs. These are inspection units, not cadastral boundaries.
"""
from collections import Counter
import argparse
import csv
import json
from pathlib import Path
import runpy

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import label
import shapely as sh

TOOLS = Path(__file__).resolve().parent
GEO = TOOLS.parent/'public/geo'
roads = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))
read = roads['read']
WEST, NORTH = -6144, -9216
WIDTH, HEIGHT = 6912, 7936
TILE = 128
TRANSFORM = Affine(2, 0, WEST, 0, 2, NORTH)


def material():
    data = np.asarray(Image.open(GEO/'island-parcels.webp'))
    assert data.shape == (HEIGHT//2, WIDTH//2, 3)
    assert not data[:, :, 2].any()
    grid = np.empty((HEIGHT, WIDTH), dtype='u1')
    for i in range(2):
        grid[i::2, ::2] = data[:, :, i] >> 4
        grid[i::2, 1::2] = data[:, :, i] & 15
    return grid


def roads_mask(streets, links):
    out = np.zeros((HEIGHT, WIDTH), dtype='u1')
    # Burn every triangle touched, including lanes narrower than one cell.
    # A shared pixel must remain a barrier even if a second road crosses it.
    def burn(polygons):
        for i in range(0, len(polygons), 16000):
            part = polygons[i:i+16000]
            valid = sh.area(part) > .00001
            if valid.any():
                rasterize(part[valid], out=out, default_value=1, transform=TRANSFORM,
                          all_touched=True)
    for kind in ('drive', 'shoulder', 'service'):
        tri = roads['clearance']['street_faces'](kind)
        burn(sh.polygons(tri[:, :, [0, 2]]))
    near = roads['triangles'](streets)['near']
    burn(sh.polygons(near[:, :, [0, 2]]))
    burn(sh.polygons(np.array(read(links))))
    return out


def inspect(city, authored, streets, links, out, atlas=None):
    island = sh.Polygon(read(GEO/'islands.json')['xiamen']).buffer(0)
    sh.prepare(island)
    field = material()
    xs = WEST+np.arange(WIDTH)*2+1
    for y in range(0, HEIGHT, TILE):
        zs = NORTH+np.arange(y, y+TILE)*2+1
        centres = sh.contains_xy(island, xs[None, :], zs[:, None])
        assert np.array_equal(field[y:y+TILE] != 0, centres), y
    print('All centre classifications matched the island', flush=True)
    road = roads_mask(streets, links)
    water = []
    for row in read(GEO/'inland-water.json')['water']:
        outer, *holes = (np.reshape(r, (-1, 2)) for r in row['rings'])
        water.append(sh.Polygon(outer, holes))
    wet = rasterize(water, out_shape=field.shape, transform=TRANSFORM, dtype='uint8')
    body = []
    for records in ([b['volume'] for b in read(city)['bodies']], read(authored)):
        for b in records:
            if not b.get('base'):
                body.append(sh.Polygon(b['rings'][0], b['rings'][1:]))
    buildings = rasterize(body, out_shape=field.shape, transform=TRANSFORM, dtype='uint8')
    if atlas:
        # Priority for the inspection map, with exactly the same grid as the
        # CSVs. Water excludes boat hulls from the footprint count.
        display = np.select([field == 0, wet > 0, road > 0, buildings > 0, field < 4, field < 12],
                            [0, 1, 2, 3, 4, 5], default=6).astype('u1')
        display.tofile(atlas)
    totals = Counter()
    land_area = 0.
    out.mkdir(exist_ok=True, parents=True)
    with (out/'windows.csv').open('w',encoding='utf-8-sig') as win, (out/'plots.csv').open('w',encoding='utf-8-sig') as lots:
        windows, plots = csv.writer(win), csv.writer(lots)
        windows.writerow(['编号','西界X','北界Z','岛内面积m²','岛内采样','内水采样','道路隔离带','楼底采样','硬地','土石','植被','地块数','未分类'])
        plots.writerow(['编号','窗口','地块内X','地块内Z','采样数','估算面积m²','楼底采样','硬地','土石','植被','未分类'])
        for iz in range(0, HEIGHT, TILE):
            for ix in range(0, WIDTH, TILE):
                z, x = NORTH+2*iz, WEST+2*ix
                box = sh.box(x, z, x+256, z+256)
                if not island.intersects(box):
                    continue
                area = island.intersection(box).area
                if not area:
                    continue
                land_area += area
                bounds = np.s_[iz:iz+TILE, ix:ix+TILE]
                m = field[bounds]
                inside = m != 0
                blue = inside & (wet[bounds] != 0)
                barrier = inside & ~blue & (road[bounds] != 0)
                ids, count = label(inside & ~blue & ~barrier)
                total = int(inside.sum())
                wet_n, road_n = int(blue.sum()), int(barrier.sum())
                # Include tiny coastal slivers in the exact-area audit even if
                # no centre falls within their intersection with a window.
                key = f'XM-{iz//TILE:02}-{ix//TILE:02}'
                n = np.bincount(ids.ravel(), minlength=count+1)
                assert n[1:].sum()+wet_n+road_n == total
                def hist(where):
                    return np.bincount(ids[where], minlength=count+1)
                mask = (ids != 0) & (buildings[bounds] != 0)
                walls = hist(mask)
                hard = hist((m >= 4) & (m < 12))
                soil = hist((m > 0) & (m < 4))
                trees = hist(m >= 12)
                assert np.array_equal(n[1:], (hard+soil+trees)[1:])
                windows.writerow([key, x, z, round(area, 4), total, wet_n, road_n, mask.sum(),
                                  hard.sum(), soil.sum(), trees.sum(), count, 0])
                # A representative point must actually fall in the component.
                # Use the nearest member to its centroid, including for curves.
                if count:
                    yy, xx = np.nonzero(ids)
                    which = ids[yy, xx]
                    den = np.maximum(n, 1)
                    scores = sum((v-(np.bincount(which, weights=v)/den)[which])**2 for v in (xx, yy))
                    order = np.lexsort((scores, which))
                    chosen = order[np.cumsum(n[1:])-n[1:]]
                    for j, k in enumerate(chosen, 1):
                        assert which[k] == j
                        plots.writerow([f'{key}-{j:03}', key, x+2*xx[k]+1, z+2*yy[k]+1,
                                        n[j], 4*n[j], walls[j], hard[j], soil[j], trees[j], 0])
                totals.update(windows=1, cells=total, water=wet_n, road=road_n,
                              walls=int(mask.sum()), hard=int(hard.sum()), soil=int(soil.sum()),
                              green=int(trees.sum()), plots=count, slivers=int(total==0),
                              single=int((n[1:]==1).sum()))
    assert abs(land_area-island.area) < .001
    assert totals['cells'] == totals['hard']+totals['soil']+totals['green']
    print(json.dumps(dict(totals, areaM2=land_area, unclassified=0)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('city', 'authored', 'streets', 'links', 'out'):
        parser.add_argument(key, type=Path)
    parser.add_argument('--atlas', type=Path, help='Optional 2 m byte grid, water and roads first')
    inspect(**vars(parser.parse_args()))
