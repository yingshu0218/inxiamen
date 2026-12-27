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


def check_court(cells,spec):
    # Court indices precede the avenue and hotel additions. Recover their
    # true faces from the shipped packet, not the survey buffers.
    layout = read('tools/data/bay-approach/future-coast.json')
    layers, = [group for i,j,group in cells if (i,j)==(2,2)]
    street,edge,lanes = [],[],[]
    for n,dest in enumerate((street,edge,lanes)):
        pts,idx = layers[n]
        after = [0,spec['avenuePlaza'].get('2,2',[0,0])[1],spec['avenueWalks']['2,2'][1]][n]
        end = len(idx)-after
        packed = np.asarray(idx[end-spec['futureCoast'][n][1]:end]).reshape(-1,3)
        dest.extend(sh.polygons(np.asarray(pts)[:,[0,2]][packed]*.001))
    road = sh.union_all(street+edge)
    paths = sh.union_all(lanes)
    footprint = sh.union_all(street+edge+lanes)
    buildings = read('src/ordinary-surveys/xm-024-haicang-avenue.json')['buildings']
    houses = {int(b['id'].split('-')[-1]):sh.Polygon(b['rings'][0])
              for b in buildings if b.get('facade',{}).get('porch')}
    restored = {55,60,64,74,79,80,117,120,123,143,145,146,148,151,152}
    assert set(layout['recovered'])==restored and restored<=set(houses)
    assert len(layout['rows'])==72 and len(houses)==141
    assert sorted(k for row in layout['rows'] for k in row)==sorted(houses)
    assert 3958<road.area<3961 and 17714<paths.area<17716
    assert min(p.distance(footprint) for p in houses.values())>.6
    assert max(houses[j].distance(paths) for j in restored)<11.5
    assert len([p for p in sh.get_parts(paths) if p.area>100])==3
    # Within the cut, a path and kerb have a 6 mm separation against
    # z-fighting. Test the five exits against the original avenue too.
    court = sh.Polygon(layout['pathCut'])
    pieces = [paths]
    for xyz,faces in layers[:2]:
        dr = sh.polygons(np.asarray(xyz)[:,[0,2]][np.asarray(faces).reshape(-1,3)]*.001)
        pieces.append(sh.union_all(dr[sh.intersects(dr,court.buffer(5))]))
    network = sh.union_all(pieces)
    lines = [sh.LineString(v) for _,v in layout['paths']]
    assert len(lines)==64
    probes = sh.points(sh.get_coordinates(sh.segmentize(lines,.5)))
    sh.prepare(network)
    gaps = probes[~sh.intersects(network,probes)]
    assert sh.dwithin(network,gaps,.015).all()
    for line in lines[-5:]:
        assert paths.intersection(line).length>25 and line.intersects(pieces[1])
    stems = np.fromfile(ROOT/'public/geo/bay-canopies.bin','<i2').reshape(-1,3)[:,:2]
    near = sh.points(stems[sh.contains_xy(court,*stems.T)])
    assert not sh.dwithin(paths,near,2.18).any()
    print('Future Coast',len(houses),'units',len(probes),'walk samples',len(near),'trees')


def geometry():
    spec = read('src/streaming/bay-road.json')
    blob = (ROOT/'public/geo/street-stream'/spec['file']).read_bytes()
    assert len(blob)==spec['bytes'] and hashlib.sha256(blob).hexdigest()[:12] in spec['file']
    cells = json.loads(gzip.decompress(blob))
    check_court(cells,spec)
    counts = np.zeros(4,int)
    groups = [[],[],[],[]]
    landing_heights = {}
    courtyard, plaza = [], []
    landings = sh.points(read('tools/data/bay-approach/links.json')['landings'])
    for x,z,layers in cells:
        assert 0<=x<4 and 0<=z<4 and len(layers)==4
        for layer,(points,indices) in enumerate(layers):
            if not indices:
                continue
            triangles = np.asarray(points,dtype=np.int64)[np.asarray(indices).reshape(-1,3)]
            edge = triangles[:,1:]-triangles[:,:1]
            assert (np.cross(edge[:,0],edge[:,1])[:,1]>0).all()
            polygons = sh.polygons(triangles[:,:,[0,2]]*.001)
            groups[layer].append(polygons)
            if layer==1 and (count:=spec['avenuePlaza'].get(f'{x},{z}')):
                plaza.extend(polygons[-count[1]//3:])
            if layer==2:
                count = spec['avenueWalks'].get(f'{x},{z}')
                if count:
                    assert len(points)>=count[0] and len(indices)>=count[1]>0
                    courtyard.extend(polygons[-count[1]//3:])
                # Test inside the actual triangles. Per-vertex checks missed
                # a patch of pavement that dipped below the slab at a join.
                norm = np.cross(edge[:,0],edge[:,1])
                hits,faces = sh.STRtree(polygons).query(landings,predicate='intersects')
                for entry,face in zip(hits,faces):
                    x,y,z = triangles[face,0]*.001
                    u,v,w = norm[face]
                    pt = landings[entry]
                    height = y-((pt.x-x)*u+(pt.y-z)*w)/v
                    assert abs(height-2.56)<.002, (pt,height)
                    landing_heights[entry] = height
            counts[layer] += len(indices)//3
    assert len(landing_heights)==len(landings)==6
    assert counts.tolist()==spec['triangles']
    # Include the hotel return east of the old cut and both tree sources.
    walks = sh.union_all(courtyard)
    assert walks.bounds[2]>-7000 and 41435<walks.area<41445
    forecourt = sh.union_all(plaza)
    assert forecourt.bounds[2]>-7000 and 14730<forecourt.area<14740
    assert not forecourt.intersects(walks)
    old = np.fromfile(ROOT/'public/scenery/canopies.bin','<i2').reshape(-1,3)[:,:2]
    near = sh.STRtree(courtyard).query(sh.points(old),predicate='dwithin',distance=2.798)[0]
    assert set(map(tuple,old[near])) <= set(map(tuple,spec['canopyGaps']))
    planted = set(map(tuple,old))-set(map(tuple,spec['canopyGaps']))
    assert not sh.intersects_xy(forecourt,*np.array(list(planted)).T).any()
    print('hotel forecourt',len(plaza),round(forecourt.area),'m²')
    print('avenue walks',len(courtyard),round(walks.area),'m²')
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


def check_links(roads, yards):
    survey = read('tools/data/bay-approach/links.json')
    assert yards['basins']==survey['basins'] and yards['porticos']==survey['porticos']
    basins = np.array([sh.Point(x,z).buffer(r) for x,z,r in yards['basins']])
    assert len(basins)==10 and len(survey['plots'])==9
    clear(roads,basins)
    assert all(sh.Polygon(p).is_valid for _,p in survey['plots'])
    deck = yards['boardwalk']
    slabs = sh.MultiPolygon([sh.Polygon(p) for p in deck['slabs']])
    assert len(slabs.geoms)==2 and slabs.is_valid
    assert sh.contains(slabs,sh.points(deck['piles'])).all()
    assert sh.contains(slabs,sh.points(deck['canopies'])).all()
    rails = sh.MultiLineString(deck['rails'])
    for pt in sh.points(survey['landings']):
        assert rails.distance(pt)>1.7 and slabs.distance(pt)<.01
    # Sample both platforms and new runs on the actual walk mesh. Existing
    # streets share some of the alley crossings and live in a separate packet.
    probes = [sh.Polygon(p).centroid for p in survey['platforms']]
    for run in survey['deckPaths']:
        probes.extend(sh.points(sh.get_coordinates(sh.segmentize(sh.LineString(run),.5))))
    hit,_ = roads[2].query(probes,predicate='dwithin',distance=.01)
    assert len(set(hit))==len(probes)
    links = [sh.LineString(p) for _,p in survey['streets']]
    assert len(links)==283
    found = set()
    for surface in roads[:3]:
        found.update(surface.query(links,predicate='intersects')[0])
    assert len(found)==len(links), set(range(len(links)))-found
    assert len(roads[2].query(sh.Point(-8945.1,-2082.8),predicate='intersects'))
    # All 16 breaks longer than one metre in the previous motor survey.
    for x,z in [(-7177,-1995.3),(-8454.5,-2398.5),(-7226.4,-3174.3),(-8475.5,3657.3),
                (-9881.3,897.7),(-10634.02,738.902),(-10061.8,1808.3),(-10086.7,1703.6),
                (-8570.7,2522.5),(-8472.8,2742),(-10898.9,1416.5),(-10583.3,-263.6),
                (-9032,2685.1),(-9251.2,3740.3),(-9383.1,3657.4),(-7505.8,-1424.9)]:
        assert len(roads[0].query(sh.Point(x,z),predicate='dwithin',distance=.002)), (x,z)
    print(len(links),'links',len(probes),'deck samples',len(basins),'basins')
    return basins


def check_approach():
    roads = geometry()
    sources = read('src/ordinary-surveys/xm-022-haicang-approach.json')
    update = read('src/ordinary-surveys/xm-023-haicang-links.json')
    previous = {b['id'] for b in sources['buildings']}
    assert not previous.intersection(update['source']['supersedes'])
    records = sources['buildings']+update['buildings']
    avenue = read('src/ordinary-surveys/xm-024-haicang-avenue.json')
    assert not set(avenue['source']['supersedes']).intersection(b['id'] for b in records)
    records.extend(avenue['buildings'])
    assert len({b['id'] for b in records})==len(records)
    buildings = np.array([sh.Polygon(r[0],r[1:]) for b in records if (r:=b['rings'])])
    sites = read('src/haicang-avenue/survey.json')
    ground = [sh.Polygon(b['ring']) for part in sites.values() for b in part if not b.get('low')]
    assert len(ground)==228
    assert not sh.STRtree(buildings).query(ground,predicate='intersects').shape[1]
    houses = np.array(ground+[sh.Polygon(b['rings'][0]) for b in avenue['buildings']])
    left,right = sh.STRtree(houses).query(houses,predicate='intersects')
    assert np.all(left==right)
    buildings = np.concatenate([buildings,ground])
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
    basins = check_links(roads,yards)
    solids = sh.STRtree(np.concatenate([basins,cargo,posts]))
    assert not solids.query(buildings,predicate='intersects').shape[1]
    occupied = sh.STRtree(np.concatenate([buildings,cargo,posts,basins]))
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
