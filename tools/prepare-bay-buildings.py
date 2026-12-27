"""Select individual approach roofs without replacing already surveyed volumes.
The reference chips are offline review inputs, never distributed as textures.
"""
import runpy
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.affinity import translate
from PIL import Image, ImageDraw

from bay_survey import AREA, ROOT, layer, parts, read, write, BAY

SURVEY = ROOT / 'src/ordinary-surveys/xm-022-haicang-approach.json'


def candidates(root):
    path = root/'cmab.json'
    if not path.is_file():
        lib = runpy.run_path(str(ROOT/'tools/prepare-urban-buildings.py'))
        rows, _ = lib['extract'](lib['fetch_city'](root), {'bay':sh.box(-16400,-4900,-6350,6400)})
        write(path, [[sh.geometry.mapping(p)['coordinates'], h, u, k] for p,h,u,k in rows])
    for rings, h, u, k in read(path):
        poly = sh.Polygon(rings[0], rings[1:])
        if not AREA.covers(poly):
            continue
        x, z = poly.centroid.coords[0]
        # Local gradient correlation of the warehouse rows and village edges
        # against LG05 and LG04. CMAB's island-wide translation is already in XZ.
        dx = min(1, max(0, (x+11300)/1300))
        p = translate(poly, round(-6+8*dx), round(8-3*dx))
        yield p, h/10, u, 'c'+str(k)
    for j,(key, height, wkb) in enumerate(read(root/'osm.json')):
        poly = sh.from_wkb(wkb)
        if poly.area>22000 or poly.area/poly.envelope.area<.22:
            continue
        # The OpenMapTiles default of 5 m isn't a measured height.
        industry = poly.area>=1300 and poly.centroid.x < -10400
        yield poly, 0 if height==5 else height, 4 if industry else 0, f'o{key}-{j}'


def sample(im, p, step):
    x,z,a,b = p.bounds
    left,top = int((x-BAY[0])/step),int((z-BAY[1])/step)
    patch = im[top:int((b-BAY[1])/step)+1,left:int((a-BAY[0])/step)+1]
    if not patch.size:
        return np.empty((0,3))
    mask = Image.new('1', (patch.shape[1],patch.shape[0]))
    draw = ImageDraw.Draw(mask)
    for j,r in enumerate([p.exterior, *p.interiors]):
        draw.polygon([((x-BAY[0])/step-left, (z-BAY[1])/step-top) for x,z in r.coords], int(j==0))
    return patch[np.array(mask)]


def appearance(im, latest, p):
    pixels = sample(im, p, 2)
    if len(pixels)<5:
        return
    r,g,b = pixels.astype(float).T
    shade = np.mean((g>r*1.10)&(g>b*1.12))
    if shade>.47 or np.mean(r+g+b)<166:
        return
    newer = sample(latest,p,10).astype(float)
    if len(newer)>4 and newer.any():
        rr,gg,bb = newer.T
        if np.mean((gg>rr*1.14)&(gg>bb*1.09))>.52 or np.mean(rr+gg+bb)<141:
            return
        if np.mean((rr>gg*1.17)&(gg>bb*1.13)&(rr>146))>.65:
            return
    return 1 if np.mean((r>1.22*g)&(r>1.3*b)&(r>110))>.21 else 0



def refine(buildings):
    # Individually inspected large roofs. Remove the open storage courts
    # and construction sites. Window coordinates below use metres, not UVs.
    rejected = {'c22591','c17662','c18305','c18423','c20717','c19176',
                'c20839','c22465','c26726','c22532','c27692'}
    windows = {
        'c22544': [(-11648,95,-11510,360)],
        'c21743': [(-12280,-10,-12000,114)],
        'c22609': [(-11878,-1475,-11680,-1190),(-11930,-1330,-11882,-1200)],
        'c25006': [(-10850,-21,-10580,130)]
    }
    for b in buildings:
        key = b['id'][6:]
        if key in rejected:
            continue
        p = sh.Polygon(b['rings'][0],b['rings'][1:])
        clips = [p]
        if key in windows:
            clips = [p.intersection(sh.box(*box)) for box in windows[key]]
        # In several villages CMAB joins adjacent roofs with narrow necks.
        # Keep only independently supported lobes, within the source perimeter.
        elif b['use']==1 and p.area>185 and not p.interiors:
            cores = [a for a in parts(p.buffer(-2.65, join_style=2)) if a.area>11]
            if len(cores)>=2:
                lobes = [p.intersection(q.buffer(2.37, join_style=2, mitre_limit=1.5)) for q in cores]
                lobes = [max(parts(q),key=lambda a:a.area) for q in lobes]
                lobes = [q for q in lobes if q.area>=43]
                if (len(lobes)>=2 and sum(q.area for q in lobes)>p.area*.55 and
                        all(a.distance(q)>.65 for i,a in enumerate(lobes) for q in lobes[i+1:])):
                    clips = lobes
        for i,q in enumerate(clips):
            if q.equals(p):
                yield b
                continue
            q = sh.set_precision(q.simplify(.12),.05)
            if q.geom_type!='Polygon' or q.area<42 or not p.buffer(.18).covers(q):
                continue
            rings = [[[round(x,2),round(z,2)] for x,z in r.coords[:-1]] for r in [q.exterior,*q.interiors]]
            yield dict(b, id=b['id']+f'-p{i}', rings=rings)

def main(root):
    im = np.asarray(Image.open(root/'sat.png'))
    latest = np.asarray(Image.open(root/'haicang.png'))
    barriers = [layer(root,k) for k in ['water','edge','paths','existing']]
    blockers = sh.STRtree([q for b in barriers for q in parts(b)])
    groups = defaultdict(list)
    ids = set()
    buildings = []
    count = Counter()
    for p,h,u,key in candidates(root):
        x,z = p.centroid.coords[0]
        # Container stacks in south yards, fuel tanks and berths are not houses.
        if (z>2900 and x<-10525) or (z>3100 and x>-10150) or (z>2230 and x<-12600):
            continue
        if p.area<42 or h>140 or not p.is_valid:
            continue
        count['candidates'] += 1
        # Deal only with small edge conflicts. Do not carve up a roof into
        # arbitrary leftover shapes where data sources disagree.
        ids_near = blockers.query(p, predicate='dwithin', distance=.48)
        if len(ids_near):
            stop = sh.union_all(sh.intersection(blockers.geometries.take(ids_near), sh.box(*p.bounds).buffer(3)))
            free = p.difference(stop.buffer(.46, join_style=2, mitre_limit=1.6))
            keep = max(parts(free), key=lambda r:r.area, default=None)
            if keep is None or keep.area < p.area*.82:
                count['occupied'] += 1
                continue
            p = keep
        p = sh.set_precision(p.simplify(.24), .05)
        if p.geom_type!='Polygon' or p.area<40 or p.buffer(-1.85).is_empty or not AREA.covers(p):
            continue
        x,z,a,b = p.bounds
        cells = [(i,j) for i in range(int(x//80),int(a//80)+1) for j in range(int(z//80),int(b//80)+1)]
        if any(p.distance(g)<.16 for cell in cells for g in groups[cell]):
            count['alternative'] += 1
            continue
        tone = appearance(im, latest, p)
        if tone is None:
            count['changedOrUnclear'] += 1
            continue
        if u==5 and p.area>1300 and h<30:
            u=4
        if u==4 and p.area>4500 and h>25:
            h=0
        rings = [[[round(xx,2),round(zz,2)] for xx,zz in r.coords[:-1]] for r in [p.exterior,*p.interiors]]
        identifier = 'hc-ap-'+key
        if identifier in ids:
            identifier += '-'+str(len(buildings))
        ids.add(identifier)
        row = dict(id=identifier, rings=rings, height=h or (12 if u==4 or p.area>700 else 9),
                   heightSource=int(bool(h)), use=u, roofTone=tone)
        if u in (4,5) or (u==0 and p.area>=1200):
            row.update(roof={'kind':'flat'},facade={'kind':'ribbon' if u==5 else 'masonry'})
        buildings.append(row)
        for cell in cells:
            groups[cell].append(p)
        count[key[0]] += 1
    buildings = list(refine(buildings))
    # Manual corrections survive a rebuild. Nine gate footprints move to the
    # separated canopy model, two merged rows are replaced by ten roof traces.
    edits = read(ROOT/'tools/data/bay-approach/adjustments.json')
    buildings.extend(edits['buildings'])
    # The later street survey replaces merged CMAB rows with roof traces.
    # Filter after assigning source ids, which can include a collision suffix.
    later = read(SURVEY.with_name('xm-023-haicang-links.json'))
    obsolete = set(later['source']['supersedes'])
    assert obsolete.issubset(b['id'] for b in buildings)
    avenue = read(SURVEY.with_name('xm-024-haicang-avenue.json'))
    # The avenue supersedes records from both earlier surveys.
    obsolete.update(avenue['source']['supersedes'])
    buildings = [b for b in buildings if b['id'] not in obsolete]
    write(SURVEY,dict(version=1,district='海沧',label='海湾进近沿线',source=edits['source'],
                      retire=edits['retire'],buildings=buildings))
    print(count,len(buildings))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
