"""Patch only the surveyed courts in the v29 ground packets.

python tools/prepare-tapu-courts.py CITY_JSON ALLEY_BIN BASE_CHECKOUT
Use the final city and street triangle exports. BASE_CHECKOUT must contain
the unmodified b9f42bd residential packets. Follow with pack-courts.mjs.
"""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import runpy

import numpy as np
import shapely as s

ROOT = Path(__file__).resolve().parents[1]
ground = runpy.run_path(str(ROOT/'tools/prepare-residential-grounds.py'))
read, step = ground['read'], ground['STEP']
survey = runpy.run_path(str(ROOT/'tools/audit-island-alleys.py'))
size = 1080


def polygon(*points):
    return s.Polygon(points)


def path(width, *points):
    return s.LineString(points).buffer(width/2, quad_segs=3)


# Extents follow both sides of each drive. The two measured entries north
# of the east garden and the Guanyin plaza podium stay outside the patch.
tapu = polygon((6480,-794),(6605,-748),(6537,-581),(6413,-627))
south = polygon((6413,-627),(6537,-581),(6473,-425),(6369,-484))
garden = polygon((6605,-748),(6693,-711),(6631,-549),(6537,-581))
promenade = polygon((6693,-711),(6772,-678),(6723,-517),(6631,-549))
west = polygon((6108,-1091),(6199,-1080),(6191,-929),(6102,-936))
pool = polygon((5144,-12),(5209,14),(5186,87),(5193,106),(5152,183),
               (5136,259),(5048,221),(5043,197))
water = s.Polygon(read(ROOT/'src/qianpu-pool.json'))
courts = s.union_all([tapu, south, garden, promenade, west, pool])
# Winding, paired paths between the planted pockets and covered entries.
walks = [
    path(2.6,(6589,-704),(6613,-693),(6647,-696),(6674,-684)),
    path(2.4,(6573,-653),(6595,-673),(6619,-670),(6635,-682),(6667,-669),(6676,-652)),
    path(2.3,(6619,-653),(6628,-639),(6654,-634),(6668,-643)),
    path(2.3,(6558,-599),(6582,-594),(6602,-609),(6621,-617)),
    path(2.1,(6479,-785),(6472,-767),(6520,-752),(6537,-764)),
    path(2.1,(6454,-681),(6478,-704),(6513,-695),(6525,-656)),
    path(2.6,(6460,-608),(6480,-601),(6499,-569),(6485,-528),(6458,-488),(6446,-445)),
    path(2.4,(6382,-536),(6429,-523),(6499,-501)),
    path(2.2,(6564,-630),(6579,-634),(6603,-624),(6616,-587)),
    path(2.7,(5150,50),(5173,88),(5161,110),(5145,142),(5143,168),(5132,193),(5106,228)),
    path(2.2,(5088,111),(5124,123),(5149,83),(5171,91)),
    path(2.5,(5055,189),(5094,216),(5131,231)),
]
terraces = [
    polygon((6668,-640),(6726,-655),(6757,-641),(6720,-550),(6650,-562)),
    polygon((6718,-689),(6753,-665),(6742,-652),(6704,-665)),
    polygon((6104,-1022),(6188,-1009),(6183,-980),(6104,-987)),
    polygon((6539,-685),(6571,-680),(6569,-632),(6534,-643)),
    water.buffer(3.1,quad_segs=3),
]


def union_local(tree, mask, radius):
    ids = tree.query(mask, predicate='dwithin', distance=radius)
    return s.union_all(tree.geometries[ids])


def revised_lanes():
    # Both endpoints identify each oriented source segment. Preserve junctions
    # with several outgoing edges even if later reviews append other districts.
    endpoints = {
        (6677,-1021,6605,-748), (6693,-711,6714,-791),
        (5698,-3150,5736,-3263), (5731,-3077,5698,-3150),
        (5736,-3263,5821,-3270), (5821,-3270,5845,-3258),
        (5821,-3270,5817,-3256), (5817,-3256,5812,-3241),
        (5817,-3256,5833,-3202), (-759,-2530,-689,-2785),
        (-544,-3014,-842,-2743), (3459,1676,3536,1579),
    }
    selected = []
    for row in read(ROOT/'src/island-lane-alignments.json'):
        source = row['source']
        if tuple(source[3:5]+source[-2:]) in endpoints:
            selected.append(row)
    assert len(selected) == len(endpoints)
    return selected


def surfaces(source, triangles):
    buildings = [b['volume'] for b in read(source)['bodies']]
    rings = [s.Polygon(b['rings'][0],b['rings'][1:]).buffer(0)
             for b in buildings if not b.get('base')]
    fresh = [s.Polygon(b['rings'][0]) for b in buildings if b.get('id','').startswith('xm-032-')]
    assert len(fresh) == 82
    floors = s.STRtree(rings)
    paving = []
    for rows in survey['triangles'](triangles).values():
        faces = s.polygons(rows[:,:,[0,2]])
        paving.append(s.STRtree(faces[s.area(faces)>1e-7]))
    paths = read(ROOT/'src/tapu-lanes.json')
    adjusted = revised_lanes()
    touched = [s.LineString(np.reshape(p[3:],(-1,2))) for p in paths]
    touched += [s.LineString(p['points']) for p in adjusted]
    mask = s.union_all([courts,water,*fresh,*[p.buffer(3.6) for p in touched]])
    pavement = s.union_all([union_local(tree,mask,5) for tree in paving]).buffer(0)
    walls = union_local(floors,courts,8)
    # Guard for the 2 cm lattice. Never carry an older curb across a lane,
    # including where the former apartment fragmented into several volumes.
    clip = s.union_all([courts,*fresh,pavement.intersection(mask)]).buffer(.045,quad_segs=1)
    available = courts.difference(s.union_all([walls,water,pavement]).buffer(.045,quad_segs=1))
    steps = walls.buffer(2.5,quad_segs=2)
    border = pavement.buffer(1.37,quad_segs=2)
    plaza = s.union_all(terraces)
    spine = s.union_all(walks)
    grass = available.difference(s.union_all([steps,border,plaza,spine]))
    beds = grass.buffer(-1.12,quad_segs=2).buffer(1.07,quad_segs=2)
    deep = beds.buffer(-2.35,quad_segs=2)
    features = [None,steps,beds.difference(deep),deep,None,None,spine,plaza]
    remaining = available
    layers = [s.Polygon()]*8
    for i in (3,2,6,7,1):
        layers[i] = remaining.intersection(features[i])
        remaining = remaining.difference(features[i])
    layers[0] = remaining
    print('infill m2', [round(f.area,1) for f in layers])
    # A cut face may extend past the end of the 3.6 m strip onto a
    # neighbouring, unchanged road. Trim the full face against its neighbours
    # before quantising it. Leave every other face in the packet untouched.
    extra = s.union_all([pavement,union_local(floors,mask,6)]).buffer(.06,quad_segs=1)
    return clip, layers, beds, s.union_all([*fresh,water,pavement.intersection(mask)]), extra


def trim_layer(layer, origin, clip, extra):
    xy, indices = layer
    if not indices:
        return False
    points = np.reshape(xy,(-1,2))*step + origin
    faces = points[np.reshape(indices,(-1,3))]
    polygons = s.polygons(faces)
    touched = s.intersects(clip,polygons)
    if not touched.any():
        return False
    pieces = ground['parts'](s.difference(polygons[touched],clip,grid_size=step))
    # Limit the second clip to nearby obstacles even in dense blocks.
    ids = extra.query(pieces,predicate='intersects')
    if ids.size:
        needed = np.unique(ids[0])
        local = s.union_all(extra.geometries[np.unique(ids[1])])
        pieces[needed] = s.difference(pieces[needed],local,grid_size=step)
    triangles = s.get_parts(s.constrained_delaunay_triangles(ground['parts'](pieces)))
    rebuilt = s.get_coordinates(triangles).reshape(-1,4,2)[:,:3]
    merged = np.concatenate((faces[~touched],rebuilt))
    layer[:] = ground['encode_triangles'](merged,origin) if len(merged) else ([],[])
    return True


def patch(args):
    clip, additions, beds, obstacle, extra = surfaces(args.source, args.triangles)
    extra = s.STRtree(s.get_parts(extra))
    directory = Path('public/geo/residential-grounds')
    (args.output/directory).mkdir(parents=True,exist_ok=True)
    (args.output/'src/residential').mkdir(parents=True,exist_ok=True)
    index = Path('src/residential/grounds-index.json')
    catalog = read(args.base/index)
    s.prepare(clip)
    for key, name in list(catalog.items()):
        origin = np.array(list(map(int,key.split('_'))))*size
        tile = s.box(*origin,*(origin+size))
        if not s.intersects(clip,tile):
            continue
        blob = (args.base/directory/name).read_bytes()
        packet = json.loads(gzip.decompress(blob))
        cell, layers, trees, edges = packet
        assert key == cell and len(layers)==8
        changed = [trim_layer(layer,origin,clip,extra) for layer in layers]
        if tile.intersects(courts):
            # Refine near grade changes and share the terrain diagonal.
            grid = ground['terrain_grid'](*origin,size,{})
            for layer, shape in zip(layers, additions):
                xy, ids = ground['triangulate'](shape.intersection(tile),grid,origin,tile.boundary)
                n = len(layer[0])//2
                layer[0].extend(xy)
                layer[1].extend(i+n for i in ids)
        runs = np.reshape(edges,(-1,2,2))
        lines = s.linestrings(runs*step+origin)
        keep = ~s.dwithin(lines,clip,.19)
        packet[3] = runs[keep].ravel().tolist()
        coords = np.reshape(trees,(-1,2))
        points = s.points(coords*step+origin)
        safe = ~s.dwithin(points,obstacle,.24)
        on_path = s.contains(courts,points) & ~s.contains(beds,points)
        packet[2] = coords[safe & ~on_path].ravel().tolist()
        if not any(changed) and not tile.intersects(courts) and len(packet[2])==len(trees) and keep.all():
            continue
        data = gzip.compress(json.dumps(packet,separators=(',',':')).encode(),compresslevel=6,mtime=0)
        new = key+'-'+hashlib.sha256(data).hexdigest()[:12]+'.json.gz'
        (args.output/directory/new).write_bytes(data)
        catalog[key] = new
        print('packet',key,(len(trees)-len(packet[2]))//2,'stems out',len(edges)//4-sum(keep),'old rims out')
    (args.output/index).write_text(json.dumps(catalog,indent=2,sort_keys=True)+'\n')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('source','triangles','base'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--output',type=Path,default=ROOT)
    patch(parser.parse_args())
