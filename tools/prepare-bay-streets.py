"""Cut Haicang roads, edge strips, walking paths and markings into real DEM faces.
The mesh uses millimetres so adjacent road and shoulder vertices stay coincident.
"""
from pathlib import Path
import gzip
import hashlib
import json
import sys
import numpy as np
import shapely as sh
from bay_links import LOOP, decks, deck_height, promenade, survey

from bay_survey import AREA, ROOT, layer, read, parts, merged, write

# Short bank/culvert crossings identified in the detailed view where the coarse
# wet mask runs over the centreline. Never extend these exceptions out to sea.
BANKS = {
    11573079270:[(-12439,204,-12338,265),(-12140,912,-12118,940)],
    12510396500:[(-9892,889,-9874,907)],
    10100241220:[(-8484,3641,-8468,3665)],
    3988946660:[(-10074,1798,-10050,1818),(-10099,1691,-10075,1715)],
    4741707260:[(-10840,-85,-10814,-16),(-10594,-277,-10572,-251)], 2656021260:[(-9798,-777,-9670,-659)],
    5530041670:[(-11293,753,-11250,786)], 1919030950:[(-8856,185,-8829,216)],
    1919030712:[(-8674,-845,-8647,-809)], 2656021562:[(-8658,-843,-8632,-814)],
    8306454832:[(-8342,-557,-8310,-524)],
    # The jetty and dock side roads here stand on narrow edges omitted
    # by the 50 m coastline grid. Only restore the surveyed service lines.
    9114271380:[(-8904,2324,-8610,2468),(-8644,3225,-8459,3655),(-8583,2471,-8491,2536),(-8486,2729,-8459,2755),
                (-8486,2752,-8299,2843),(-8590,2884,-8467,2964)],
    6631103032:[(-7592,-1939,-7549,-1881)],
    2659426550:[(-9176,-773,-9141,-680)],
    8389016162:[(-9363,998,-9330,1030),(-9357,1392,-9330,1434)],
}


def surface(root):
    ground = np.asarray(read(root/'grade.json')['terrain'])
    grid = sh.polygons(ground[:,:,[0,2]])
    tree = sh.STRtree(grid)

    centre = decks(read(root/'lines.json'))
    landings = sh.MultiPoint(survey()['landings'])

    def generate(shape, paint=False, walk=False):
        # Node all crossings with the actual terrain edges before triangulation.
        shapes = np.array(list(parts(shape)),dtype=object)
        if not len(shapes):
            return [[],[]]
        cells, ids = tree.query(shapes, predicate='intersects')
        cut = sh.intersection(shapes[cells], grid[ids])
        if walk:
            # Without intermediate bank vertices a long triangle can span a
            # landing and dip through the concrete slab between its corners.
            near = sh.dwithin(cut,landings,22)
            cut[near] = sh.segmentize(cut[near],1.5)
        inside = sh.area(cut)>.002
        triangles, origin = sh.get_parts(sh.constrained_delaunay_triangles(cut[inside]),return_index=True)
        keep = sh.area(triangles)>.002
        pts = sh.get_coordinates(triangles[keep]).reshape(-1,4,2)[:,:3]
        dem = ground[ids[inside][origin[keep]]]
        m = dem[:,1:,:]-dem[:,:1,:]
        n = np.cross(m[:,0,:],m[:,1,:])
        dis = pts-dem[:,:1,[0,2]]
        heights = dem[:,:1,1]-(dis*n[:,None,[0,2]]).sum(axis=2)/n[:,1:2]
        # Keep local lake crossings clear of the rendered water plane.
        ftz = (pts[:,:,0]>-11260)&(pts[:,:,0]<-10540)&(pts[:,:,1]>230)&(pts[:,:,1]<1410)
        quay = (pts[:,:,0]>-8920)&(pts[:,:,0]<-8290)&(pts[:,:,1]>2300)&(pts[:,:,1]<3660)
        h = np.maximum(np.where(quay,1.58,.94), heights)+np.where(ftz,.332,.16)+(.049 if paint else 0)
        if walk:
            deck_height(pts, h, centre)
        v = np.stack((pts[:,:,0],h,pts[:,:,1]),axis=2)
        up = np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])[:,1]
        v[up<0] = v[up<0,::-1,:]
        xyz, idx = np.unique(np.rint(v.reshape(-1,3)*1000).astype(np.int32), axis=0, return_inverse=True)
        t = xyz[idx.reshape(-1,3)].astype(np.int64)
        keep = np.cross(t[:,1]-t[:,0], t[:,2]-t[:,0])[:,1]>0
        return [xyz.tolist(),idx.reshape(-1,3)[keep].reshape(-1).tolist()]
    return generate


def paint(lines, road):
    # Short centre marks only on mapped main corridors, clear of junctions.
    paths = np.array([sh.LineString(coords) for k,w,span,ramp,key,coords in lines if
                      not ramp and w>=8 and k in ('primary','trunk','motorway','secondary','tertiary')])
    paths = paths[sh.length(paths)>31]
    counts = np.floor((sh.length(paths)-18)/15).astype(int)
    station = np.arange(counts.sum())-np.repeat(counts.cumsum()-counts, counts)
    paths = np.repeat(paths, counts)
    a = sh.get_coordinates(sh.line_interpolate_point(paths,station*15+10))
    b = sh.get_coordinates(sh.line_interpolate_point(paths,station*15+16))
    strokes = sh.buffer(sh.linestrings(np.stack([a,b],axis=1)),.16,cap_style=2)
    sh.prepare(road)
    strokes = strokes[sh.contains_properly(road,strokes)]
    return sh.union_all(strokes,grid_size=.005)


def main(root):
    lines = read(root/'lines.json')
    blocked = layer(root,'existing')
    allowances = [layer(root,'bridges')]
    for k,w,bridge,ramp,key,coords in lines:
        for bounds in BANKS.get(key,[]):
            g = sh.LineString(coords).intersection(sh.box(*bounds))
            if not g.is_empty:
                allowances.append(g.buffer(w/2+2))
    exempt = merged(allowances)
    wet = layer(root,'water').difference(exempt)
    window = AREA.union(LOOP).difference(blocked).difference(wet)
    road = layer(root,'roads').intersection(window)
    edge = layer(root,'edge').intersection(window).difference(road)
    walks = promenade(lines,layer(root,'paths'),wet,layer(root,'hydro'),layer(root,'bridges'))
    path = walks.intersection(AREA).difference(blocked).difference(road.union(edge))
    for name,g in zip(['drive','verge','walk'],[road,edge,path]):
        (root/(name+'.wkb')).write_bytes(g.wkb)
    marks = paint(lines,road)
    clip = surface(root)
    print('total area',*[round(a.area) for a in [road,edge,path,marks]],flush=True)
    packets = []
    counts = np.zeros(4,dtype=int)
    # Bound the per-cell triangle count and permit frustum culling.
    for i in range(4):
        for j in range(4):
            x,z = -14600+i*1860, -3400+j*2000
            cell = sh.box(x,z,x+1860+(84 if i==3 else 0),z+2000)
            layers = []
            for n,shape in enumerate([road,edge,path,marks]):
                cut = sh.clip_by_rect(shape,*cell.bounds)
                if not cut.is_valid:
                    cut = cut.buffer(0)
                mesh = clip(cut,n==3,n==2)
                counts[n] += len(mesh[1])//3
                layers.append(mesh)
            if any(m[1] for m in layers):
                packets.append([i,j,layers])
    blob = gzip.compress(json.dumps(packets,separators=(',',':')).encode(), compresslevel=6,mtime=0)
    name = 'bay-'+hashlib.sha256(blob).hexdigest()[:12]+'.json.gz'
    (ROOT/'public/geo/street-stream'/name).write_bytes(blob)
    write(ROOT/'src/streaming/bay-road.json',dict(file=name,bytes=len(blob),triangles=counts.tolist()))
    print(name,len(blob),counts)


if __name__=='__main__':
    main(Path(sys.argv[1]))
