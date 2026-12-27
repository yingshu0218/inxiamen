# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=2", "shapely>=2.1,<3", "pillow>=10"]
# ///
"""Offline checks on the actual shipped material controls and bay packet."""
import gzip
import hashlib
import json
from pathlib import Path
import math

import numpy as np
from PIL import Image
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT/name).read_bytes())


def check_map():
    for name,size in [('ground',(4096,3450)),('bay',(2480,2667)),('arrival',(2240,1800))]:
        asset = f'/geo/{name}-materials.webp'
        source = 'src/arrival-terrain.js' if name=='arrival' else 'src/geography.js'
        code = (ROOT/source).read_text()
        assert asset in code and 'shadeGround(' in code
        assert '/geo/ground.webp' not in code and '/geo/arrival-coast.webp' not in code
        with Image.open(ROOT/('public'+asset)) as im:
            assert im.size==size
            data = np.asarray(im)
            for channel in (0,2):
                assert np.isin(data[:,:,channel],[0,64,128,192,255]).all()
            if name=='arrival':
                legacy = np.asarray(Image.open(ROOT/'public/geo/arrival-coast.webp'))
                assert np.array_equal(data[:,:,3],legacy[:,:,3])
        print('control',name,size)


def geometry():
    spec = read('src/streaming/bay-road.json')
    blob = (ROOT/'public/geo/street-stream'/spec['file']).read_bytes()
    assert len(blob)==spec['bytes'] and hashlib.sha256(blob).hexdigest()[:12] in spec['file']
    cells = json.loads(gzip.decompress(blob))
    counts = np.zeros(4,int)
    groups = [[],[],[],[]]
    for x,z,layers in cells:
        assert 0<=x<4 and 0<=z<4 and len(layers)==4
        for layer,(points,indices) in enumerate(layers):
            if not indices:
                continue
            triangles = np.asarray(points,dtype=np.int64)[np.asarray(indices).reshape(-1,3)]
            edge = triangles[:,1:]-triangles[:,:1]
            assert (np.cross(edge[:,0],edge[:,1])[:,1]>0).all()
            groups[layer].append(sh.polygons(triangles[:,:,[0,2]]*.001))
            counts[layer] += len(indices)//3
    assert counts.tolist()==spec['triangles']
    print('road triangles',counts)
    return [sh.STRtree(np.concatenate(g)) for g in groups]


def rect(x,z,w,d,angle):
    a = math.radians(angle)
    c,s = math.cos(a),math.sin(a)
    return sh.Polygon([(x+c*u-s*v,z+s*u+c*v) for u,v in
                       [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]])


def clear(roads, shapes):
    for surface in roads[:3]:
        hit,idx = surface.query(shapes,predicate='intersects')
        assert not len(idx), (len(idx),shapes[hit[0]].bounds)


def check_approach():
    roads = geometry()
    sources = read('src/ordinary-surveys/xm-022-haicang-approach.json')
    buildings = np.array([sh.Polygon(r[0],r[1:]) for b in sources['buildings'] if (r:=b['rings'])])
    assert sh.is_valid(buildings).all()
    clear(roads,buildings)
    yards = read('src/coast/bay-yards.json')
    posts = []
    for ring,legs in yards['gates']:
        cover = sh.Polygon(ring)
        assert len(legs)>=3
        for x,z in legs:
            post = rect(x,z,1.12,1.12,0)
            assert cover.covers(post)
            posts.append(post)
    clear(roads,np.array(posts))
    cargo = np.array([rect(x/10,z/10,12.2,7.35,a) for x,z,a,_,_ in yards['stacks']])
    clear(roads,cargo)
    trees = np.fromfile(ROOT/'public/geo/bay-canopies.bin','<i2').reshape(-1,3)
    stems = sh.points(trees[:,:2])
    clear(roads,stems)
    occupied = sh.STRtree(np.concatenate([buildings,cargo,posts]))
    assert occupied.query(stems,predicate='intersects').shape[1]==0
    # At these gates the original solid blocks used to sever both carriageways.
    for x,z in [(-11859.7,2103.9),(-12092.3,2070.5),(-11922.7,2190),(-12032.2,1986.9),
                (-10482.5,713.4),(-10481.9,725.3),(-11705.6,2130.2),(-9244.6,3666.2),
                (-11094.9,3082),(-8725.1,2345.3),(-8476,3525.2),(-9157.9,-713.8),
                (-8529.5,2928.5),(-8374.7,2802.5)]:
        assert len(roads[0].query(sh.Point(x,z),predicate='intersects')), (x,z)
    print(len(buildings),'bodies',len(posts),'columns',len(cargo),'cargo groups',len(trees),'trees')


if __name__=='__main__':
    check_map()
    check_approach()
