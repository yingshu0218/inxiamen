# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.24", "shapely>=2.1,<3", "pillow>=10"]
# ///
"""Screen each island volume using a local orthophoto cache. No tile downloads.

Example inputs are the two exports from check-island-footprints.mjs and an
imagery directory containing 17-{column}-{row}.jpg plus sources.json (Esri
4326 image footprints with SRC_DATE, SRC_DATE2, SRC_DESC and SRC_RES).
Scores describe image evidence, never a demolition or a surveyed wall offset.
"""
import argparse
import csv
import hashlib
import json
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely as sh
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ZOOM = 17
SCALE = 256 * 2**ZOOM


def read(path):
    return json.loads(path.read_bytes())


def shape(rings):
    p = sh.Polygon(rings[0], rings[1:])
    return p if p.is_valid else p.buffer(0)


def project(x, z):
    a = (118.125 + x/101220 + 180) * (SCALE/360)
    b = (1-np.arcsinh(np.tan(np.deg2rad(24.48-z/111100)))/np.pi) * (SCALE/2)
    return a, b


def dates(root):
    scenes = []
    for record in read(root/'sources.json')['features']:
        f = record['attributes']
        date = datetime.fromtimestamp(f['SRC_DATE2']/1000, timezone.utc).date()
        assert date.strftime('%Y%m%d') == str(f['SRC_DATE'])
        if not f['MinMapLevel'] <= ZOOM <= f['MaxMapLevel']:
            continue
        p = sh.Polygon()
        for ring in record['geometry']['rings']:
            coords = [((lon-118.125)*101220, (24.48-lat)*111100) for lon, lat in ring]
            p = p.symmetric_difference(sh.Polygon(coords).buffer(0))
        sh.prepare(p)
        scenes.append((p, date.isoformat()+' '+f['SRC_DESC']))
    return scenes


@lru_cache(maxsize=128)
def tile(root, i, j):
    # Fail explicitly on a gap in the mosaic. Never pad it with black pixels.
    with Image.open(root/f'{ZOOM}-{i}-{j}.jpg') as im:
        assert im.size == (256, 256)
        return np.asarray(im.convert('RGB'))


def window(root, geom):
    x, z, u, v = geom.bounds
    a, b = project(x, z)
    c, d = project(u, v)
    left, top = int(a)-7, int(b)-7
    right, bottom = int(c)+8, int(d)+8
    rgb = np.empty((bottom-top, right-left, 3), np.uint8)
    for i in range(left//256, (right-1)//256+1):
        for j in range(top//256, (bottom-1)//256+1):
            l, t = max(left, i*256), max(top, j*256)
            r, h = min(right, i*256+256), min(bottom, j*256+256)
            rgb[t-top:h-top, l-left:r-left] = tile(root,i,j)[t-j*256:h-j*256, l-i*256:r-i*256]
    mask = Image.new('1', (right-left, bottom-top))
    draw = ImageDraw.Draw(mask)
    edges = []
    for part in sh.get_parts(geom):
        if part.geom_type != 'Polygon':
            continue
        for i, ring in enumerate([part.exterior, *part.interiors]):
            path = np.column_stack(project(*np.asarray(ring.coords).T)) - [left, top]
            draw.polygon([tuple(p) for p in path], fill=int(i==0))
            edges.append(path)
    return rgb, np.asarray(mask), edges


def evidence(root, geom):
    rgb, mask, edges = window(root, geom)
    r, g, b = rgb[mask].astype(np.float32).T
    gray = rgb.astype(np.float32) @ np.array([.299, .587, .114], np.float32)
    # In very thin courtyards the mask can be empty at this scale.
    if not len(r):
        return [0, 0, '', '', '', '', '', '', '低于分辨率']
    green = np.mean((g > r+6) & (g > b+3) & (g > 33))
    dark = np.mean(gray[mask] < 47)
    p = np.concatenate([e[:-1] for e in edges])
    delta = np.concatenate([np.diff(e, axis=0) for e in edges])
    lengths = np.hypot(*delta.T)
    # Sample evenly along the entire perimeter, including interior courtyards.
    n = min(384, max(8, round(lengths.sum())))
    cum = lengths.cumsum()
    pos = (np.arange(n)+.5)*(cum[-1]/n)
    # Keep the incoming edge at corners despite projection rounding.
    k = np.searchsorted(cum, pos-1e-5)
    tangent = delta[k]/lengths[k,None]
    normal = tangent[:,::-1] * [1,-1]
    xy = p[k]+tangent*(pos-cum[k]+lengths[k])[:,None]-.5
    # Compare brightness across each edge in a +/- 4 pixel normal search.
    coords = xy[:,None,:]+normal[:,None,:]*np.arange(-5,6)[None,:,None]
    x, y = np.moveaxis(coords, -1, 0)
    ix, iy = x.astype(int), y.astype(int)
    dx, dy = x-ix, y-iy
    v = ((1-dy)*((1-dx)*gray[iy,ix]+dx*gray[iy,ix+1]) +
         dy*((1-dx)*gray[iy+1,ix]+dx*gray[iy+1,ix+1]))
    contrast = abs(v[:,2:]-v[:,:-2])
    near = np.mean(contrast[:,3:6].max(axis=1) >= 22)
    local = np.mean(contrast.max(axis=1) >= 22)
    deviation = gray[mask].std()
    if len(r) < 30:
        tag = '小尺度'
    elif green >= .55:
        tag = '植被占比高'
    elif dark >= .68:
        tag = '阴影或暗面'
    elif deviation < 12 and near < .25:
        tag = '内部均质且边缘弱'
    elif near < .3 and local-near >= .25:
        tag = '邻近边缘较强'
    elif near < .3:
        tag = '边缘弱'
    else:
        tag = '有边缘响应'
    return [len(r), n, round(float(gray[mask].mean()),2), round(float(deviation),2),
            *(round(float(q),4) for q in [green, dark, near, local]), tag]


def audit(city, authored, root, out, coastal=False):
    island = shape([read(ROOT/'public/geo/islands.json')['xiamen']])
    sh.prepare(island)
    scenes = dates(root)
    details = read(authored)
    parts = sh.STRtree([shape(item['rings']) for item in details])
    with out.open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['模型类别','导出序号','轮廓指纹','中心经度','中心纬度','占地㎡','相对地形高差m','影像时相及来源',
                         '内部像素','边界采样点','亮度均值','亮度标准差','植被色比例','暗像素比例',
                         '近边响应率','邻域响应率','影像筛查','复查机位'])
        for kind, records in [('常规体量', (b['volume'] for b in read(city)['bodies'])),
                              ('手工分件', details)]:
            count = 0
            for i, record in enumerate(records):
                p = shape(record['rings'])
                if coastal:
                    if island.contains(p.centroid) or not island.intersects(p):
                        continue
                elif not island.contains(p.centroid):
                    continue
                x, z = p.centroid.coords[0]
                key = hashlib.sha1(sh.to_wkb(p.normalize(),byte_order=1)).hexdigest()[:16]
                dates_at = sorted({label for area,label in scenes if area.intersects(p)})
                height = record['height'] - record.get('terrain',0)
                roof = record['height'] + record.get('base',0) + record.get('ground',[0,0])[1]
                w, n, e, south = p.bounds
                # Focus the whole tower when a single record represents its base.
                if kind == '手工分件':
                    adjacent = parts.query(p, predicate='intersects')
                    roof = max(roof, *(details[j]['height'] for j in adjacent))
                clearance = max(86, 2.7*(e-w), 1.4*(south-n))
                altitude = round(roof + clearance)
                pose = (f'?tour=free&time=1427&cam={(w+e)*.5:.1f},{altitude},'
                        f'{(south+n)*.5+clearance/np.tan(1.52):.1f},0,-1.52,0,54')
                writer.writerow([kind, i, key, round(118.125+x/101220,7), round(24.48-z/111100,7),
                                 round(p.area,2), round(height,2), '|'.join(dates_at),
                                 *evidence(root,p), pose])
                count += 1
            print(kind, count, flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ['city','authored','images','out']:
        cli.add_argument(name, type=Path)
    cli.add_argument('--coastal',action='store_true',
                     help='Only features crossing the island boundary with an offshore centroid')
    args = cli.parse_args()
    audit(args.city, args.authored, args.images, args.out, args.coastal)
