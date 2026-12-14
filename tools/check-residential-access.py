# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26", "scipy>=1.12", "mapbox-vector-tile>=2"]
# ///
"""Measure connected paving from the actual packets, including cross-tile joins.

Optional ties are short walking links from isolated entrance paving. Frontage
proposals are generated against the previous packets, then screened against
scene imagery before baking. Neither pass can move a building or a street.
"""
import argparse
from copy import copy
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
import shapely as s

lanes = runpy.run_path(str(Path(__file__).with_name('prepare-residential-lanes.py')))
ground = lanes['ground']
read, parts, nearby = ground['read'], ground['parts'], ground['nearby']
GEO, ROOT = ground['GEO'], ground['ROOT']


def pavement(args):
    """Collapse each tile on the 2 cm integer lattice before joining edges."""
    result = []
    areas = np.zeros(8)
    for tile, name in read(args.index).items():
        payload = (args.directory/name).read_bytes()
        if hashlib.sha256(payload).hexdigest()[:12] not in name:
            raise ValueError(f'Corrupt packet {name}')
        key, layers, _, _ = json.loads(gzip.decompress(payload))
        assert key==tile and len(layers)==8
        offset = np.array(list(map(int,tile.split('_'))))*54000
        faces = []
        for k,(xy,index) in enumerate(layers):
            if not index:
                continue
            points = np.reshape(xy,(-1,2))+offset
            polys = s.polygons(points[np.reshape(index,(-1,3))])
            areas[k] += s.area(polys).sum()*.0004
            if k in (2,3):
                continue
            try:
                sheet = s.coverage_union_all(polys)
                if not sheet.is_valid:
                    sheet = s.make_valid(sheet)
            except s.errors.GEOSException:
                sheet = s.union_all(polys,grid_size=1)
            faces.extend(parts(sheet))
        if faces:
            # Adjacent materials can split their common edge at different
            # stations. Keep separate faces, join them by distance below.
            result.extend(s.transform(faces,lambda xy:xy*.02))
    return np.array(result), np.around(areas,1).tolist()


def connectivity(patches, roads, houses):
    tree = s.STRtree(patches)
    x,y = tree.query(patches,predicate='dwithin',distance=.04)
    graph = coo_matrix((np.ones(len(x),dtype=bool),(x,y)),shape=(len(patches),)*2)
    _, component = connected_components(graph,directed=False)
    direct,_ = roads.query(patches,predicate='dwithin',distance=.10)
    public = np.isin(component,np.unique(component[direct]))
    p,h = houses.query(patches,predicate='dwithin',distance=.04)
    attached, accessible = np.zeros((2,len(houses.geometries)),bool)
    attached[h] = True
    accessible[h[public[p]]] = True
    isolated = np.unique(component[p[~accessible[h]]])
    groups = [patches[component==k] for k in isolated]
    return attached,accessible,groups,patches[public]


def around_corner(source, target, region, mask, gradient, limit):
    """Find a short footway between two paved areas, not just their nearest corners.

    Both seeds and destinations are *inside* the paving. A small raster is
    used only to find the corridor. Exact clearance is checked again after
    removing artificial grid bends and rounding the coordinates.
    """
    step = .65
    left, top, right, bottom = region.bounds
    x,z = np.meshgrid(np.arange(left,right,step),np.arange(top,bottom,step))
    valid = s.contains_xy(region,x,z) & ~s.intersects_xy(mask,x,z)
    i,j = np.rint((x+6500)/5).astype(int), np.rint((z+9500)/5).astype(int)
    slope = gradient[j,i]
    valid &= slope<.30
    start = valid & s.contains_xy(source,x,z)
    end = valid & s.contains_xy(target,x,z)
    if not start.any() or not end.any():
        return
    ids = np.arange(x.size).reshape(x.shape)
    index, weights = [], []
    for dz,dx in ((0,1),(1,0),(1,1),(1,-1)):
        a = (slice(dz,None),slice(max(dx,0),x.shape[1]+min(dx,0)))
        b = (slice(None,x.shape[0]-dz),slice(max(-dx,0),x.shape[1]-max(dx,0)))
        ok = valid[a] & valid[b]
        if dz and dx:
            ok &= valid[a[0],b[1]] & valid[b[0],a[1]]
        index.append((ids[a][ok],ids[b][ok]))
        weights.append(step*np.hypot(dx,dz)*(1+(slope[a][ok]+slope[b][ok])*.75))
    i,j = np.concatenate(index,axis=1)
    graph = coo_matrix((np.concatenate(weights),(i,j)),shape=(x.size,x.size)).tocsr()
    costs, prev, _ = dijkstra(graph,indices=ids[start],directed=False,min_only=True,
                               limit=limit*1.45,return_predecessors=True)
    dest = ids[end]
    k = dest[np.argmin(costs[dest])]
    if not np.isfinite(costs[k]):
        return
    chain = [k]
    while prev[k]>=0:
        k = prev[k]
        chain.append(k)
    if len(chain)<2:
        return
    coords = np.column_stack((x.ravel(),z.ravel()))[chain[::-1]]
    for tol in (2.4,1.2,.6,.35):
        simple = s.LineString(coords).simplify(tol)
        line = s.LineString(np.round(simple.coords,2))
        if (line.length<=limit and region.covers(line) and line.disjoint(mask) and
                lanes['check_grade'](line,gradient,True)):
            return line


def ties(args, island, groups, reached, roads, routing, buildings):
    gradient = lanes['grade_grid'](args.grade)
    _,_,reserves,_ = lanes['survey'](args.cache,island)
    targets = s.STRtree([*reached,*roads.geometries])
    parcels = s.STRtree([ground['polygon']([b['ring'], *b.get('holes',[])])
                         for b in read(GEO/'residential-blocks.json')['blocks']])
    obstacles = buildings,routing['blocked'],reserves
    inland = island.buffer(-1)
    entries = []
    for group in groups:
        # Connect only a short gap to an already accessible surface. Restrict
        # to a clear corridor even where a building entrance is inside a wall.
        group = group[s.area(group)>1]
        if not len(group):
            continue
        a,b = targets.query(group,predicate='dwithin',distance=52)
        if not len(a):
            continue
        candidates = list(s.shortest_line(group[a],targets.geometries[b]))
        # If the closest corner is a wall, try the unobstructed parts of
        # each surface. An exact-width test on the entire line still applies.
        source = s.union_all(group)
        local = source.envelope.buffer(54)
        mask = s.union_all([lanes['buffered'](t,local,1.05) for t in obstacles])
        clear = s.difference(group,mask)
        other = s.difference(s.intersection(targets.geometries[b],local),mask)
        candidates.extend(s.shortest_line(clear[a],other))
        for line in sorted((p for p in candidates if p is not None and p.length<=34),
                           key=lambda p:p.length):
            if line.length<.05 or not lanes['check_grade'](line,gradient,True):
                continue
            if line.length>13 and (line.length>24 or not len(roads.query(line,predicate='intersects'))):
                if not any(lot.buffer(6).covers(line) for lot in nearby(parcels,line)):
                    continue
            if any(len(index.query(line,predicate='dwithin',distance=.94))
                   for index in obstacles):
                continue
            if not island.contains(line.buffer(1)):
                continue
            entries.append(np.round(line.coords,2).tolist())
            break
        else:
            # Keep long walks inside the same parcel. Elsewhere allow
            # only a short connection within this group of houses.
            target = s.union_all(s.intersection(targets.geometries[np.unique(b)],local))
            lots = nearby(parcels,source)
            regions = [(lot.buffer(5).intersection(local),52) for lot in lots]
            if not len(lots):
                regions.append((source.buffer(24).difference(lanes['buffered'](parcels,local,1)),24))
            bends = []
            for region,limit in regions:
                region = region.intersection(inland)
                if region.is_empty or not region.intersects(target):
                    continue
                line = around_corner(source,target,region,mask,gradient,limit)
                if line is not None and not any(len(t.query(line,predicate='dwithin',distance=.94))
                                                for t in obstacles):
                    bends.append(line)
            if bends:
                entries.append(list(min(bends,key=lambda p:p.length).coords))
    return entries


def frontages(args, island, homes, buildings, attached, reached, streets, routing, reserves):
    """Propose at most one pedestrian approach per previously unpaved home.

    Look outward from a real wall, never from a centroid or an arbitrary
    corner. Only an existing connected surface, a sidewalk or a local street
    can be the destination. Never route across neighbouring sites to get there.
    """
    grade = lanes['grade_grid'](args.grade)
    roots = s.STRtree([*reached,*routing['sidewalks'].geometries,
                       *(shape for _,shape in routing['streets'])])
    fixed = routing['blocked']
    parcels = s.STRtree([ground['polygon']([b['ring'], *b.get('holes',[])])
                         for b in read(GEO/'residential-blocks.json')['blocks']])
    results = []
    for i in np.flatnonzero(~attached):
        house = homes.geometries[i]
        if (house.geom_type!='Polygon' or
                any(len(t.query(house,predicate='intersects')) for t in (fixed,reserves,parcels))):
            continue
        ids = roots.query(house,predicate='dwithin',distance=24)
        if not len(ids):
            continue
        wall = s.orient_polygons(house).exterior
        candidates = []
        for a,b in zip(wall.coords,wall.coords[1:]):
            length = np.linalg.norm(np.subtract(b,a))
            if length<4:
                continue
            along = np.subtract(b,a)/length
            normal = np.array([along[1],-along[0]])
            for fraction in ([.5,.27,.73] if length>=12 else [.5]):
                mid = a+along*(length*fraction)
                lines = s.shortest_line(s.Point(mid),roots.geometries[ids])
                for line in lines:
                    if not 2.2<=line.length<=24:
                        continue
                    cosine = np.dot(np.subtract(line.coords[-1],mid),normal)/line.length
                    if cosine<.78:
                        continue
                    score = line.length+18*(1-cosine)+abs(.5-fraction)*4-min(length,14)*.17
                    candidates.append((score,mid,along,line,length*min(fraction,1-fraction)))
        if not candidates:
            continue
        window = house.envelope.buffer(30)
        other = [g for g in nearby(buildings,window) if not g.equals(house)]
        veto = s.STRtree([*other, *nearby(fixed,window), *nearby(reserves,window),
                          *nearby(parcels,window)])
        for _,mid,along,line,margin in sorted(candidates,key=lambda row:row[0]):
            if not lanes['check_grade'](line,grade,True) or line.intersection(house).length>.01:
                continue
            # Do not aim at an existing pavement on the far side of a road.
            if any(line.intersection(g).length>.05 for g in nearby(streets,line)):
                continue
            reach = min(margin-.25,10.)
            for half in (reach,1.1):
                edge = along*min(reach,4.4)
                coords = np.round([mid-edge,mid+edge,line.coords[-1]],2).tolist()
                row = [int(i),*coords,round(half,2)]
                lot = ground['doorstep'](row)[0]
                if (not island.covers(lot) or len(veto.query(lot,predicate='dwithin',distance=.08))
                        or not lanes['check_grade'](lot.exterior,grade,True)):
                    continue
                results.append(row)
                break
            else:
                continue
            break
    return results


def main(args):
    routing = {'streets':[]}
    data = ground['masks'](args,routing)
    island, street, _, _, _, building, home = data[:7]
    roads = s.STRtree([*street.geometries,*routing['sidewalks'].geometries])
    patches,areas = pavement(args)
    attached,connected,groups,reached = connectivity(patches,roads,home)
    parcels = read(GEO/'residential-blocks.json')['blocks']
    summaries, contacts = [],set()
    for i,b in enumerate(parcels):
        parcel = ground['polygon']([b['ring'], *b.get('holes',[])])
        ids = home.query(parcel,predicate='intersects')
        contacts.update(ids)
        summaries.append([i,len(ids),int(attached[ids].sum()),int(connected[ids].sum())])
    ids = sorted(contacts)
    report = dict(tiles=len(read(args.index)), areaM2=areas, parcels=len(summaries),
                  parcelHomes=len(ids), paved=int(attached[ids].sum()),
                  linked=int(connected[ids].sum()), islandPaved=int(attached.sum()),
                  islandLinked=int(connected.sum()), isolatedGroups=len(groups))
    print(report,flush=True)
    if args.baseline_index:
        # Compare identities on the same roof/road export. A net increase
        # alone can conceal a previously connected row losing its access.
        prior = copy(args)
        prior.index, prior.directory = args.baseline_index, args.baseline_directory
        before, _ = pavement(prior)
        previous, linked = connectivity(before,roads,home)[:2]
        def locations(mask):
            return s.get_coordinates(s.centroid(home.geometries[mask])).round(2).tolist()
        report['comparison'] = dict(
            before=int(linked.sum()), beforeInParcels=int(linked[ids].sum()),
            gainedXZ=locations(connected & ~linked), lostXZ=locations(linked & ~connected),
            lostPavingXZ=locations(previous & ~attached))
        print('New contacts',len(report['comparison']['gainedXZ']),
              'lost',len(report['comparison']['lostXZ']),flush=True)
    if args.verify_links:
        # A garden may sever the path *past* the end of a new walk even
        # when the whole walk is paved. Check the household identity after
        # rebuilding the cross-tile components, not just endpoint coverage.
        city_sha = hashlib.sha256(args.source.read_bytes()).hexdigest()
        config = ground['residential_input'](args.verify_links, 'links', city_sha, home.geometries)
        ids = [row[0] for row in config.get('fronts', [])]
        report['doorsteps'] = dict(count=len(ids), unlinked=[i for i in ids if not connected[i]])
        print('Frontages',report['doorsteps'],flush=True)
    if args.propose:
        links = ties(args,island,groups,reached,roads,routing,building)
        args.propose.write_text(json.dumps(dict(sourceSHA256=hashlib.sha256(args.source.read_bytes()).hexdigest(),
                                    links=links),separators=(',',':'))+'\n')
        print('Proposed links',len(links))
    if args.propose_fronts:
        reserves = lanes['survey'](args.cache,island)[2]
        fronts = frontages(args,island,home,building,attached,reached,street,routing,reserves)
        args.propose_fronts.write_text(json.dumps(fronts,separators=(',',':'))+'\n')
        print('Proposed façades',len(fronts))
    report['perParcel'] = summaries
    args.report.write_text(json.dumps(report,separators=(',',':'))+'\n')
    if args.verify_links and report['doorsteps']['unlinked']:
        raise SystemExit('A residential doorstep does not connect to a street. See report.')
    if args.baseline_index and (report['comparison']['lostXZ'] or report['comparison']['lostPavingXZ']):
        raise SystemExit('A previous residential connection or paved frontage is missing. See report.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('source','authored','ground','surfaces','grade','cache','report'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--index',type=Path,default=ROOT/'src/residential/grounds-index.json')
    parser.add_argument('--directory',type=Path,default=GEO/'residential-grounds')
    parser.add_argument('--propose',type=Path)
    parser.add_argument('--propose-fronts',type=Path,help='Review inferred pedestrian frontages separately')
    parser.add_argument('--verify-links',type=Path,help='Assert every installed frontage reaches a street')
    parser.add_argument('--baseline-index',type=Path)
    parser.add_argument('--baseline-directory',type=Path)
    args = parser.parse_args()
    if bool(args.baseline_index)!=bool(args.baseline_directory):
        parser.error('Supply both the earlier index and its packet directory.')
    main(args)

