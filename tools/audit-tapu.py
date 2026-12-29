"""Check the v30 buildings, pool and lanes against actual streamed data.

python tools/audit-tapu.py CITY_JSON ALLEY_BIN
Export the same volumes and alley triangles used by audit-island-alleys.py.
"""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import runpy
import sys

import numpy as np
import shapely as s

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT/'src'
GEO = ROOT/'public/geo'
audit = runpy.run_path(str(ROOT/'tools/audit-island-alleys.py'))
read = audit['read']


def footprints(city):
    assert hashlib.sha256(city.read_bytes()).hexdigest()==read(GEO/'city-blocks/manifest.json')['sourceSHA256']
    records = {b['id']:b for path in (SRC/'ordinary-surveys').glob('xm-032-*.json')
               for b in read(path)['buildings']}
    volumes = [b['volume'] for b in read(city)['bodies']]
    actual = {v['id']:v for v in volumes if v.get('id','').startswith('xm-032-')}
    assert len(actual)==82 and records.keys()==actual.keys()
    for key,b in records.items():
        assert all(actual[key].get(k)==b[k] for k in ('height','rings','use'))
        assert actual[key].get('roof')==b.get('roof')
    pool = s.Polygon(read(SRC/'qianpu-pool.json'))
    assert all(pool.disjoint(s.Polygon(b['rings'][0],b['rings'][1:]).buffer(0))
               for b in volumes if abs(b['x']-5165)<240 and abs(b['z']-138)<240)
    print('buildings',len(records),'pool area',round(pool.area,2))
    return s.union_all([pool]+[s.Polygon(b['rings'][0]) for b in records.values()])


def polylines():
    district = read(SRC/'tapu-lanes.json')
    # Include every arm of both moved T junctions, never a proximity join.
    alignments = runpy.run_path(str(ROOT/'tools/prepare-tapu-courts.py'))['revised_lanes']()
    assert len(district)==22 and len(alignments)==12
    changes = { (5821,-3270):(5829,-3276), (5817,-3256):(5831,-3256) }
    directory = GEO/'street-stream'
    rows = Counter(tuple(r) for tile in read(directory/'manifest.json')['tiles']
                   for r in json.loads(gzip.decompress((directory/tile['file']).read_bytes())))
    for a in alignments:
        src, pts = a['source'], a['points']
        for old,new in [(tuple(src[3:5]),pts[0]),(tuple(src[-2:]),pts[-1])]:
            assert changes.get(old,old)==tuple(new)
        assert not rows[tuple(src)]
        district.append([*src[:3],*sum(pts,[])])
    lines = []
    for r in district:
        assert rows[tuple(r)]==1
        lines.append((r[0],s.LineString(np.reshape(r[3:],(-1,2)))))
    print('new lanes by kind', {k:round(sum(l.length for j,l in lines[:22] if j==k),2) for k in (-1,0)})
    return lines


def validate(patches, lines, protected):
    for k, triangles in patches.items():
        faces = s.polygons(triangles[:,:,[0,2]])
        tree = s.STRtree(faces[s.area(faces)>1e-7])
        assert not len(tree.query(protected,predicate='intersects')), k
        checked = 0
        for kind,line in lines:
            if kind<0 and k=='mid':
                continue
            ids = tree.query(line,predicate='dwithin',distance=.012)
            surface = s.union_all(tree.geometries[ids])
            assert surface.buffer(.005).covers(line), (k,line)
            checked += 1
        print(k,checked,'continuous lines, no building or pool intersections')


def courts(protected):
    pool = np.array(read(SRC/'qianpu-pool.json'))
    tangent = np.roll(pool,-1,axis=0)-np.roll(pool,1,axis=0)
    bank = s.Polygon(pool + 2.86*tangent[:,::-1]*[1,-1]/np.linalg.norm(tangent,axis=1)[:,None])
    assert bank.is_valid and bank.contains(s.Polygon(pool))
    checked_bank = False
    clearance, rims = float('inf'), 0
    for key,name in read(SRC/'residential/grounds-index.json').items():
        origin = np.array(list(map(int,key.split('_'))))*1080
        if not s.dwithin(protected,s.box(*origin,*(origin+1080)),2):
            continue
        data = (GEO/'residential-grounds'/name).read_bytes()
        assert hashlib.sha256(data).hexdigest()[:12] in name
        tile,layers,_,edges = json.loads(gzip.decompress(data))
        assert key==tile
        for layer,(xy, indices) in enumerate(layers):
            if not indices:
                continue
            points = np.reshape(xy,(-1,2))*.02+origin
            faces = s.polygons(points[np.reshape(indices,(-1,3))])
            if layer==6 and key=='4_0':
                gap = s.distance(bank,faces).min()
                assert gap>1, gap
                checked_bank = True
                print('path outside pool slope',round(gap,3))
            hits = s.STRtree(faces).query(protected,predicate='intersects')
            assert not len(hits), (key,len(hits))
        if edges:
            runs = s.linestrings(np.reshape(edges,(-1,2,2))*.02+origin)
            clearance = min(clearance,s.distance(protected,runs).min()-.135)
            rims += len(runs)
    assert checked_bank and clearance > 0
    print('clear ground packets, checked',rims,'rim segments, least gap',round(clearance,3))


if __name__=='__main__':
    protected = footprints(Path(sys.argv[1]))
    validate(audit['triangles'](Path(sys.argv[2])),polylines(),protected)
    courts(protected)
