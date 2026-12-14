# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Validate the unchanged XM-031 packets against a different, pinned city bake."""
import gzip
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import shapely as s

def read(path):
    return json.loads(Path(path).read_bytes())

def footprints(path, expected):
    data = Path(path).read_bytes()
    assert hashlib.sha256(data).hexdigest() == expected
    rows = json.loads(data)['bodies']
    polys = []
    for row in rows:
        v = row['volume']
        if v.get('base',0):
            continue
        p = s.Polygon(v['rings'][0], v['rings'][1:]).buffer(0)
        if not p.is_empty:
            polys.append(p)
    return len(rows), s.STRtree(polys)

def run(previous, current):
    blocks = read('public/geo/city-blocks/manifest.json')
    city = read('public/geo/city-stream/manifest.json')
    assert blocks['revision']==city['revision'] and city['cellMeters']==1080
    tiles = {t['id']:t for t in city['tiles']}
    files = read('src/residential/grounds-index.json')
    extents = read('src/residential/grounds-index.extents.json')
    original = read('tools/data/residential-lanes.json')['sourceSHA256']
    assert read('tools/data/residential-links.json')['sourceSHA256']==original
    n0, before = footprints(previous,original)
    n1, after = footprints(current,blocks['sourceSHA256'])
    old = set(s.to_wkb(s.normalize(before.geometries)))
    newer = set(s.to_wkb(s.normalize(after.geometries)))
    additions = s.from_wkb(list(newer-old))
    island = s.Polygon(read('public/geo/islands.json')['xiamen']).buffer(-3)
    delta = s.STRtree(additions)
    result = dict(revision=city['revision'], priorSource=original, currentSource=blocks['sourceSHA256'],
        bodies=[n0,n1], grounded=[len(old),len(newer)], changedGrounds=len(additions),
        changedIsland=int(s.intersects(additions,island).sum()),tiles=len(files),expanded=len(extents),
        layers=[0]*8, affectedTiles={}, overlaps=[], treeAndEdgeHits=0)
    assert set(extents)<=set(files)<=set(tiles)
    for key,name in files.items():
        tile=tiles[key]
        payload=Path('public/geo/residential-grounds',name).read_bytes()
        assert name==f"{key}-{hashlib.sha256(payload).hexdigest()[:12]}.json.gz"
        id_,layers,trees,edges=json.loads(gzip.decompress(payload))
        assert id_==key and len(layers)==8 and tile['grid']==list(map(int,key.split('_')))
        origin=np.array(tile['grid'])*1080
        def coord(xy): return np.reshape(xy,(-1,2))*.02+origin
        lo,hi=np.reshape(tile['bounds'],(2,2))
        if key in extents:
            a,b=np.reshape(extents[key],(2,2))
            lo=np.minimum(lo,a)
            hi=np.maximum(hi,b)
        bounds=s.box(*lo,*hi)
        nearby=delta.query(bounds,predicate='intersects')
        if len(nearby):
            result['affectedTiles'][key]=len(nearby)
        for k,(xy,index) in enumerate(layers):
            if not xy:
                assert not index
                continue
            points=coord(xy)
            assert np.all(points>=lo-1e-6) and np.all(points<=hi+1e-6),key
            tri=np.reshape(index,(-1,3))
            assert tri.min()>=0 and tri.max()<len(points)
            result['layers'][k]+=len(tri)
            if not len(nearby):
                continue
            polygons=s.polygons(points[tri])
            i,j=delta.query(polygons,predicate='intersects')
            if len(i):
                clash=s.intersection(polygons[i],additions[j])
                # Retained pieces still inside a previous footprint add no obstruction.
                j0=before.query(bounds,predicate='intersects')
                oldshape=s.union_all(before.geometries[j0])
                added=s.area(s.difference(clash,oldshape)).sum()
                # trim-xianhou.py clips to the nearest millimetre in both axes.
                # Preserve raw changes and fail if any lie outside that error band.
                band=(.5**.5)*.001
                beyond=s.area(s.difference(clash,oldshape.buffer(band,quad_segs=32))).sum()
                result['overlaps'].append(dict(tile=key,layer=k,area=float(s.area(clash).sum()),
                                               new=float(added),outsideRounding=float(beyond)))
        if len(nearby):
            for shapes in (s.points(coord(trees)),s.linestrings(coord(edges).reshape(-1,2,2))):
                result['treeAndEdgeHits']+=int(delta.query(shapes,predicate='intersects').shape[1])
    print(json.dumps(result,indent=2))
    assert not result['treeAndEdgeHits'] and all(i['outsideRounding']==0 for i in result['overlaps'])
if __name__=='__main__':
    run(*sys.argv[1:])
