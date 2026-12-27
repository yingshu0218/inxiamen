"""Finish the avenue after the city export, bay street and ground passes.

python tools/prepare-haicang-avenue.py work
work holds city.json, grade.json, lines.json, water.wkb and prior.wkb.
Keep streets outside the Future Coast estate. Extend walks and hotel frontage on open ground.
"""
from pathlib import Path
import gzip
import hashlib
import json
import runpy
import sys

import numpy as np
from PIL import Image
import rasterio.features
import shapely as sh
from scipy.spatial import cKDTree

import future_coast
from bay_survey import BAY, ROOT, layer, parts, read, write

FILES = ROOT / 'public/geo'
PACKETS = FILES / 'street-stream'
INDEX = ROOT / 'src/streaming/bay-road.json'
EXTENT = sh.box(-10062,-2290,-6890,2550)
PLAN = read(ROOT / 'tools/data/bay-approach/avenue.json')


def outlines(root):
    sites = read(ROOT / 'src/haicang-avenue/survey.json')
    polygons = [sh.Polygon(b['ring']) for group in sites.values() for b in group if not b.get('low')]
    for item in read(root/'city.json')['bodies']:
        body = item['volume']
        if -10200<body['x']<-6730 and -2400<body['z']<2690:
            ring,*holes = body['rings']
            polygons.append(sh.Polygon(ring,holes).buffer(0))
    polygons.extend(sh.Polygon(p) for p in read(ROOT/'src/coast/bay-yards.json')['porticos'])
    return sh.union_all(polygons)


def read_base(root,houses,surface):
    spec = read(INDEX)
    packet = json.loads(gzip.decompress((PACKETS/spec['file']).read_bytes()))
    roads = [layer(root,'prior').intersection(EXTENT)]
    for i,j,layers in packet:
        if i<2:
            continue
        # Strip an earlier extension without cutting the old street mesh.
        for n,key in [(1,'avenuePlaza'),(2,'avenueWalks')]:
            count = spec.get(key,{}).get(f'{i},{j}')
            if count:
                pts,idx = layers[n]
                del pts[-count[0]:]
                del idx[-count[1]:]
        if (i,j)==(2,2):
            court = future_coast.replace(layers, spec.get('futureCoast'), surface, houses)
        for pts,idx in layers[:3]:
            if not idx:
                continue
            faces = np.asarray(pts)[:,[0,2]][np.asarray(idx).reshape(-1,3)]*.001
            polys = sh.polygons(faces)
            roads.append(sh.union_all(polys[sh.intersects(polys,EXTENT)]))
    return packet,sh.union_all(roads),court


def walks(blocked,roads):
    paths = [sh.LineString(line).buffer(w/2,quad_segs=3) for w,line in PLAN['paths']]
    clipped = sh.union_all(paths).difference(blocked.buffer(.64,quad_segs=2))
    # A blocked centreline must not leave a thread of pavement around a wall.
    clipped = clipped.buffer(-.77,quad_segs=2).buffer(.77,quad_segs=2)
    linked = [g for g in parts(clipped) if g.distance(roads)<.001]
    net = sh.union_all(linked).simplify(.038).difference(roads.buffer(.006,quad_segs=2))
    return sh.union_all([g for g in parts(net) if g.area>6 and g.distance(roads)<.012])


def hotel_front(blocked,roads,paths):
    # East of the material atlas, cut the forecourt into the terrain like
    # the sidewalk it meets. Keep tree wells around the older optical samples.
    hotel, = [sh.Polygon(p) for kind,p in PLAN['plots'] if kind=='hotel']
    tree = np.fromfile(ROOT/'public/scenery/canopies.bin','<i2').reshape(-1,3)[:,:2]
    inside = sh.points(tree[sh.contains_xy(hotel,*tree.T)])
    wells = sh.union_all(sh.buffer(inside[~sh.dwithin(paths,inside,2.8)],3.6,quad_segs=3))
    open_ground = hotel.difference(wells).difference(blocked.buffer(.3,quad_segs=2))
    front = open_ground.difference(roads.buffer(.03)).difference(paths.buffer(.02))
    return sh.union_all([q for q in parts(front) if q.area>15])


def pack(packet,paths,front,surface,court):
    counts = np.zeros(4,dtype=int)
    extra,plaza = {},{}
    for i,j,layers in packet:
        x,z = -14600+i*1860,-3400+j*2000
        # The hotel return extends east of the original apron cut.
        right = EXTENT.bounds[2] if i==3 else x+1860
        cell = sh.box(x,z,right,z+2000)
        for n,shape,delta in [(1,front,plaza),(2,paths,extra)]:
            patch = shape.intersection(cell)
            if patch.area:
                vertices,faces = surface(patch)
                pts,idx = layers[n]
                offset = len(pts)
                pts.extend(vertices)
                idx.extend(offset+k for k in faces)
                delta[f'{i},{j}'] = [len(vertices),len(faces)]
        counts += [len(idx)//3 for pts,idx in layers]
    blob = gzip.compress(json.dumps(packet,separators=(',',':')).encode(),compresslevel=6,mtime=0)
    name = 'bay-'+hashlib.sha256(blob).hexdigest()[:12]+'.json.gz'
    (PACKETS/name).write_bytes(blob)
    # The original optical canopy and the later bay samples overlap at
    # Qiaonan. Apply the same path setback to both without editing the
    # optical source or allocating a second runtime triangle index.
    old = np.fromfile(ROOT/'public/scenery/canopies.bin','<i2').reshape(-1,3)[:,:2]
    old = old[sh.contains_xy(EXTENT,*old.T)]
    gaps = old[sh.dwithin(paths,sh.points(old),2.8)]
    write(INDEX,dict(file=name,bytes=len(blob),triangles=counts.tolist(),
                     futureCoast=court,avenueWalks=extra,avenuePlaza=plaza,canopyGaps=gaps.tolist()))
    print(name,extra)


def plants(turf,clear,paths,plots,houses,roads):
    path = FILES/'bay-canopies.bin'
    old = np.fromfile(path,'<i2').reshape(-1,3)
    near = sh.points(old[:,:2])
    # Regenerate inside the gardens only. Keep all other valid samples,
    # including the earlier container-stack and customs-canopy clearances.
    obstructed = sh.union_all([plots,future_coast.GARDEN,clear.buffer(5),paths.buffer(2.8)])
    keep = old[~sh.intersects(obstructed,near)]
    rng = np.random.default_rng(4813)
    x,z = np.mgrid[-10005:-6990:14,-2250:2500:14].reshape(2,-1)
    v = np.column_stack((x,z)) + rng.integers(-3,4,(len(x),2))
    space = turf.difference(clear.buffer(6.4)).difference(paths.buffer(3.8))
    sh.prepare(space)
    v = v[sh.contains_xy(space,*v.T)]
    v = v[cKDTree(keep[:,:2]).query(v)[0]>8]
    size = rng.integers(50,86,len(v))+256*rng.integers(0,4,len(v))
    # Reuse mature trees where the same seed location remains clear.
    sizes = {(x,z):h for x,z,h in old}
    size = [sizes.get(tuple(point),h) for point,h in zip(v,size)]
    planted = np.vstack([keep,np.column_stack([v,size])])
    fill = future_coast.infill(houses,roads.union(paths),planted)
    np.vstack([planted,fill]).astype('<i2').tofile(path)
    print('trees',len(old),len(keep),len(v))


def material(houses,roads,wet,paths):
    path = FILES/'bay-materials.webp'
    data = np.array(Image.open(path))
    # The control grid increases southward, following the scene Z axis.
    transform = rasterio.transform.from_origin(BAY[0],BAY[1],
        (BAY[2]-BAY[0])/data.shape[1],(BAY[1]-BAY[3])/data.shape[0])
    def draw(g,tone):
        if not g.is_empty:
            mask = rasterio.features.rasterize([(g,1)],data.shape[:2],transform=transform,dtype='uint8')
            data[mask!=0] = tone

    zones = {k:sh.union_all([sh.Polygon(p) for kind,p in PLAN['plots'] if kind==k]).difference(wet)
             for k in ['garden','works','stone','hotel']}
    zones['stone'] = zones['stone'].union(zones.pop('hotel'))
    plots = sh.union_all(list(zones.values()))
    turf = zones['garden'].difference(zones['works']).difference(zones['stone'])
    for k,tone in [('garden',(255,121,0)),('works',(0,137,255)),('stone',(0,176,0))]:
        draw(zones[k],tone)
    draw(turf.buffer(-9),(255,173,0))
    front = houses.intersection(plots.buffer(9))
    draw(front.buffer(6,join_style=2),(0,163,0))
    draw(front.buffer(2.6,join_style=2),(0,103,0))
    draw(front,(0,52,0))
    draw(paths.buffer(1),(0,145,0))
    drive = roads.intersection(plots.buffer(1))
    draw(drive.buffer(1.5),(0,161,0))
    draw(drive,(0,98,0))
    # The narrow yards have planting up to the small entry apron.
    # The avenue's six-metre tower setback would pave the entire court.
    court = future_coast.GARDEN.difference(wet)
    draw(court,(255,149,0))
    draw(front.buffer(1.1).intersection(court),(0,116,0))
    draw(roads.intersection(court),(0,130,0))
    Image.fromarray(data).save(path,lossless=True,method=4)
    plants(turf,sh.union_all([houses,wet,roads]),paths,plots,houses.union(wet),roads)


def main(root):
    houses = outlines(root)
    surface = runpy.run_path(str(ROOT/'tools/prepare-bay-streets.py'))['surface'](root)
    packet,roads,court = read_base(root,houses,surface)
    wet = layer(root,'water').intersection(EXTENT)
    paths = walks(houses.union(wet),roads)
    print('footpaths',round(paths.area),'m²',len(list(parts(paths))),'pieces')
    (root/'avenue.wkb').write_bytes(paths.wkb)
    front = hotel_front(houses.union(wet),roads,paths)
    print('hotel forecourt',round(front.area),'m²')
    pack(packet,paths,front,surface,court)
    material(houses,roads,wet,paths)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
