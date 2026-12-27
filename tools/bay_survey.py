"""Plan view of the Haicang approach. Inputs: bay_data.py and bay-grade.mjs.
Run with an unmodified reference city (v21) as the second argument.
"""
from collections import Counter
from pathlib import Path
import gzip
import json
import sys

import numpy as np
import shapely as sh

from bay_data import BAY, records
from bay_links import LOOP, supplements

ROOT = Path(__file__).resolve().parents[1]
WIDTH = dict(motorway=23, trunk=21, primary=17, secondary=14, tertiary=10, minor=6.2, service=4.4, path=2.5)
LAND = sh.box(*BAY)
# Follow the mainland around the south container pier, excluding islands and
# the separate sea crossing. Use the terrain and actual shore for the final cut.
COAST = sh.Polygon([(-14600,-3400),(-7160,-3400),(-7160,-1330),(-8140,-180),
                    (-9090,590),(-9090,1620),(-8550,2130),(-8170,2520),(-8320,2780),
                    (-8230,3200),(-8200,4440),(-10200,4440),(-14600,3320)])
AREA = LAND.intersection(COAST)


def read(path):
    return json.loads(Path(path).read_bytes())


def write(path, obj):
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'))+'\n')


def parts(geom, kind='Polygon'):
    if geom.geom_type == kind:
        if not geom.is_empty:
            yield geom
    elif hasattr(geom, 'geoms'):
        for item in geom.geoms:
            yield from parts(item, kind)


def merged(objects):
    return sh.union_all(sh.make_valid(np.array(list(objects), dtype=object)), grid_size=.01).buffer(0)


def city_footprints(city, box=LAND):
    result = {}
    for tile in read(city/'manifest.json')['tiles']:
        if not box.intersects(sh.box(*tile['bounds'])):
            continue
        for level in ['near', 'mid', 'far', 'collision']:
            data = gzip.decompress((city/'cells'/Path(tile[level]['url']).name).read_bytes())
            for row in json.loads(data)['records']:
                rings = row['rings']
                p = sh.Polygon(rings[0], rings[1:]).buffer(0)
                if p.intersects(box):
                    result[p.normalize().wkb] = p
    return list(result.values())


def work(root, city):
    grade = read(root/'grade.json')
    baseline = read(city/'manifest.json')['revision']=='41de377ed8e9'
    water = merged(sh.box(*b) for b in grade['water'])
    dedicated = []
    for name, triangles in grade['reserved'].items():
        if '鼓浪屿' not in name:
            # The FTZ apron (style 22) is a ground slab, not an obstruction.
            # Keep the slab during building selection, open it to streets in the final pass.
            dedicated += [sh.Polygon(q) for style, h, q in triangles
                          if not (not baseline and name=='海沧港综保区北片' and style==22 and h<.24)]
    # Snap generated faces only once, in the final mesh. A second buffer
    # around a pre-existing street used to cut a slit at every junction.
    old = merged(dedicated) if baseline else sh.union_all(dedicated)
    built = merged(city_footprints(city, LAND.union(LOOP)))
    sea, throat = [], []
    lines, osm, lake, fields, summaries = [], [], [], [], Counter()
    for layer, p, key, g in records(root):
        if not baseline and layer=='transportation' and key==1919030870:
            for line in parts(g.intersection(LOOP), 'LineString'):
                if line.length > 1:
                    throat.append(['minor', WIDTH['minor'], False, False, key, list(line.coords)])
        if not AREA.intersects(g):
            continue
        k = p.get('class')
        if layer=='water' and k=='ocean':
            sea.append(g)
        elif layer == 'water' and k not in ('ocean','swimming_pool'):
            lake.append(g)
        elif layer == 'landuse' and k in ('pitch', 'track'):
            fields.append(g)
        elif layer == 'building' and not p.get('render_min_height'):
            for a in parts(g):
                if a.area > 36 and AREA.covers(a):
                    osm.append([key, p.get('render_height'), a.wkb_hex])
        elif layer == 'transportation' and k in WIDTH:
            if p.get('brunnel') == 'tunnel' or p.get('layer',0)<0 or p.get('access') == 'no':
                continue
            if k == 'path' and p.get('subclass') in ('steps','bridleway'):
                continue
            width = WIDTH[k]
            if p.get('oneway') and k not in ('service','path'):
                width = max(4.5, width*.60)
            if p.get('ramp'):
                width = max(4.8, min(width, 6.1))
            bridge = p.get('brunnel') == 'bridge'
            for line in parts(g.intersection(AREA), 'LineString'):
                if line.length < 1:
                    continue
                lines.append([k, round(width,2), bridge, bool(p.get('ramp')), key, list(line.coords)])
                summaries[k] += line.length
    lake = merged(lake)
    water = merged([water, lake.buffer(2)])
    if not baseline:
        lines.extend(throat)
        lines.extend(supplements())
    hydro = merged([lake,*sea])
    (root/'hydro.wkb').write_bytes(hydro.wkb)
    old = old.buffer(.08 if baseline else .00076, join_style=2, mitre_limit=1.6)
    setback = built.buffer(.5, join_style=2)
    if not baseline:
        # The short landing ends on the facade. Only drop the half-metre
        # planting clearance at the door, keeping the actual wall intact.
        door = sh.box(-9203.2, -636.2, -9199.4, -632.2)
        setback = setback.difference(door.difference(built.buffer(.01)))
    blocked = (merged if baseline else sh.union_all)([old, setback, *fields])
    print('km', {k:round(v/1000,2) for k,v in summaries.items()}, 'OSM footprints',len(osm))
    print('reserved area m²',*[round(a.area) for a in [blocked, built, old, lake]])
    write(root/'osm.json',osm)
    write(root/'lines.json',lines)
    for tag,g in dict(water=water, existing=blocked, prior=old, houses=built).items():
        (root/(tag+'.wkb')).write_bytes(g.wkb)
    # One continuous footprint per use. This removes the overlap at junctions.
    geoms = {'roads':[], 'edge':[], 'paths':[], 'bridges':[]}
    for k, w, bridge, ramp, key, coords in lines:
        line = sh.LineString(coords)
        margin = .55 if w<7 else 1.15
        def band(r):
            return line.buffer(r, cap_style=3, join_style=2, mitre_limit=1.5)
        if k=='path':
            geoms['paths'].append(band(w/2))
        else:
            geoms['roads'].append(band(w/2))
            geoms['edge'].append(band(w/2+margin))
        # Mapped local spans only. Do not extend the surface into open sea.
        if bridge and not (line.centroid.x>-8140 and line.centroid.y<-1130):
            geoms['bridges'].append(band(w/2+margin+1.5))
    for tag,arr in geoms.items():
        g = merged(arr)
        (root/(tag+'.wkb')).write_bytes(g.wkb)
    print('approach',len(lines),'lines')


def layer(root, key):
    return sh.from_wkb((root/(key+'.wkb')).read_bytes())


if __name__ == '__main__':
    work(Path(sys.argv[1]), Path(sys.argv[2]))
