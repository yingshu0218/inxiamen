# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26", "scipy>=1.12", "mapbox-vector-tile>=2"]
# ///
"""Estimate private approaches on Xiamen Island, before splitting the terrain into tiles.

Only uses a local OpenFreeMap cache (z14 / <x>-<y>.pbf). Output coordinates in
metres are visual guides, never sent to traffic routing, collision or navigation.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import runpy

import mapbox_vector_tile
import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
import shapely as s
from shapely.geometry import shape

ground = runpy.run_path(str(Path(__file__).with_name('prepare-residential-grounds.py')))
GEO, ROOT = ground['GEO'], ground['ROOT']
read, parts, polygon = ground['read'], ground['parts'], ground['polygon']
nearby, union = ground['nearby'], ground['union']
SNAPSHOT = '20261122_124456_pt'


def bounds(x, y):
    lon = x / 16384 * 360 - 180
    lat = np.rad2deg(np.arctan(np.sinh(np.pi * (1 - 2 * y / 16384))))
    return (lon - 118.125) * 101220, (24.48 - lat) * 111100


def survey(cache, island):
    protected = {'school', 'kindergarten', 'college', 'hospital', 'university', 'cemetery',
                 'industrial', 'commercial', 'military', 'stadium', 'pitch', 'playground',
                 'railway', 'track', 'construction', 'retail', 'bus_station', 'library'}
    lines, gates, reserves, hashes = [], [], [], {}
    for x in range(13560, 13580):
        for y in range(7030, 7055):
            if not island.intersects(s.box(*bounds(x,y), *bounds(x+1,y+1))):
                continue
            path = cache / f'{x}-{y}.pbf'
            blob = path.read_bytes()
            hashes[path.name] = hashlib.sha256(blob).hexdigest()
            data = mapbox_vector_tile.decode(blob, default_options={'y_coord_down':True})
            for layer in ('landuse','landcover','park','transportation','poi','water'):
                for feature in data.get(layer, {}).get('features', []):
                    tags = feature['properties']
                    kind, sub = tags.get('class'), tags.get('subclass')
                    if layer == 'poi':
                        if kind not in ('gate','lift_gate','swing_gate'):
                            continue
                    elif layer == 'transportation':
                        if kind not in ('service','minor','path') or sub in ('platform','cycleway'):
                            continue
                        if tags.get('brunnel') or tags.get('layer') or tags.get('access')=='no':
                            continue
                    elif layer not in ('water','park') and kind not in protected and sub not in (
                            'garden','park','wetland','forest','wood','beach','recreation_ground'):
                        continue
                    geom = shape(feature['geometry'])
                    if not geom.is_valid:
                        geom = s.make_valid(geom)
                    geom = geom.intersection(s.box(0,0,4096,4096))
                    piece = s.transform(geom, lambda a,b: bounds(x+a/4096, y+b/4096), interleaved=False)
                    for g in s.get_parts(piece):
                        if g.is_empty or not island.intersects(g):
                            continue
                        if layer == 'transportation':
                            if g.geom_type == 'LineString' and g.length>2:
                                lines.append((kind, g))
                        elif layer == 'poi':
                            if g.geom_type == 'Point':
                                gates.append(g)
                        elif g.area>2:
                            reserves.append(g)
    return lines, s.STRtree(gates), s.STRtree(reserves), hashes


def buffered(tree, window, width=0):
    rows = nearby(tree,window)
    if not len(rows):
        return s.Polygon()
    geom = s.union_all(s.intersection(rows,window), grid_size=.005)
    return geom.buffer(width, quad_segs=2)


def network(site, roofs, obstacles, streets, motors, local, gates, small, walk, gradient):
    """Use a grid aligned to long façades, then validate the exact swept width.

    Only actual street edges are roots. Multiple buildings share each approach.
    Re-root on the growing spine for each branch. A dense courtyard gets a
    narrower pedestrian connection instead of squeezing an access road into it.
    """
    step = 1.65 if walk else 2.25
    radius = 1.12 if walk else (1.85 if small else 2.25)
    segments = [np.diff(np.asarray(g.exterior.coords),axis=0) for g in s.get_parts(roofs)]
    edges = np.concatenate(segments)
    # Fourth angular moment treats both street-block axes as equivalent.
    angle = np.angle(np.sum(np.linalg.norm(edges,axis=1)**1.5 *
                     np.exp(4j*np.arctan2(edges[:,1],edges[:,0])))) / 4
    cs, sn = np.cos(angle), np.sin(angle)
    rot = np.array([[cs,sn],[-sn,cs]])
    coords = s.get_coordinates(site) @ rot.T
    reach = 33 if walk else 22
    lo, hi = coords.min(0)-reach-1, coords.max(0)+reach+1
    u,v = np.meshgrid(np.arange(lo[0],hi[0],step), np.arange(lo[1],hi[1],step))
    x,z = cs*u-sn*v, sn*u+cs*v
    def inside(geom):
        return s.contains_xy(geom,x,z)
    def distance(mask):
        return distance_transform_edt(~mask)*step
    inner = inside(site)
    if not inner.any():
        return []
    keepout = obstacles.buffer(radius+.65,quad_segs=3)
    gi = np.rint((x+6500)/5).astype(int)
    gj = np.rint((z+9500)/5).astype(int)
    blocked = inside(keepout) | (gradient[gj,gi]>=(.30 if walk else .155))
    target = streets if walk else motors
    road = inside(target.buffer(.45))
    if not road.any():
        return []
    near_road = distance(road)
    deep = distance(~inner)
    outside = distance(inner)
    walls = distance(blocked)
    homes = distance(inside(union(roofs)))
    # Stay inside the court except at a short, direct approach to a kerb.
    inside_gate = inner | ((near_road+outside<reach) & (outside<reach-2))
    valid = inside_gate & ~blocked & (homes<=(42 if small else 56))
    sources = road & valid
    if not sources.any():
        return []
    # Penalise backtracking outside the parcel and shortcuts through a forecourt.
    cost = 1 + np.maximum(0,6-walls)*.19 + np.maximum(0,6-deep)*.27
    cost += (~inner)*1.7 + np.maximum(0,homes-17)*.055
    cost += inside(streets.buffer(1.3) if not walk else streets)*1.5
    neighbours, weights = [], []
    ids = np.arange(x.size,dtype=np.int32).reshape(x.shape)
    for dz,dx in ((0,1),(1,0),(1,1),(1,-1)):
        a,b = (slice(dz,None),slice(max(dx,0),x.shape[1]+min(dx,0))), (
            slice(0,x.shape[0]-dz),slice(max(-dx,0),x.shape[1]-max(dx,0)))
        ok = valid[a] & valid[b]
        if dz and dx:
            ok &= valid[a[0],b[1]] & valid[b[0],a[1]]
        neighbours.append((ids[a][ok],ids[b][ok]))
        weights.append((cost[a][ok]+cost[b][ok])*(.79 if dz and dx else .5))
    i,j = np.concatenate(neighbours,axis=1)
    weight = np.concatenate(weights)
    # A virtual source prices gate choices, favouring mapped entrances and local streets.
    seeds = ids[sources]
    toll = np.where(inside(local)[sources],2.,9.)
    if len(gates):
        marked = inside(s.buffer(s.MultiPoint(gates),5))
        if (marked & valid).any():
            toll += np.minimum(24,distance(marked)[sources])*.85
            weight *= np.where(marked.ravel()[i] | marked.ravel()[j],.38,1.)
    root = x.size
    graph = csr_matrix((np.r_[weight,weight,toll],
                       (np.r_[i,j,np.full(len(seeds),root)],np.r_[j,i,seeds])),
                       shape=(root+1,root+1))
    candidates = valid & (deep>(2 if walk else 4)) & (homes>=(2 if walk else 4)) & (homes<18)
    candidates &= near_road>(5 if walk else 10)
    if not candidates.any():
        return []
    points = np.column_stack((x.ravel(),z.ravel()))
    first, prev = dijkstra(graph,indices=root,return_predecessors=True)
    reached = np.isfinite(first[:-1]).reshape(x.shape)
    candidates &= reached
    depth = np.minimum(near_road,deep+28)
    centre = np.minimum(9,walls)+np.minimum(8,deep)-np.abs(homes-9)*.35
    chosen, occupied = [], np.zeros(x.shape,bool)
    limit = min(12,1+int(site.area/(12500 if small else 9000)))
    for _ in range(limit+5):
        k = len(chosen)
        if k>=limit:
            break
        if not candidates.any():
            break
        if not k:
            score = depth+centre*1.35-np.maximum(first[:-1].reshape(x.shape)*step-155,0)*.62
        else:
            gap = distance(occupied)
            candidates &= (gap>32) & (near_road>19)
            if not candidates.any():
                break
            dist, prev, _ = dijkstra(graph,indices=ids[occupied],min_only=True,
                                     return_predecessors=True)
            detour = dist[:-1].reshape(x.shape)*step
            candidates &= (detour < gap*2.35+19) & (detour<172)
            if not candidates.any():
                break
            score = np.minimum(gap,near_road*1.5)+centre-.14*detour
        node = np.argmax(np.where(candidates,score,-np.inf))
        route = [node]
        while 0 <= prev[node] < root:
            node = prev[node]
            route.append(node)
        route.reverse()
        if len(route)<4:
            break
        raw = s.LineString(points[route])
        if not k:
            join = s.shortest_line(s.Point(points[route[0]]),target)
            if join.length>.01:
                raw = s.LineString([join.coords[-1],*raw.coords])
        else:
            join = s.shortest_line(s.Point(points[route[0]]),union(chosen))
            raw = s.LineString([join.coords[-1],*raw.coords])
        width = radius if not k or walk else 1.8
        path = smooth(raw,obstacles,width)
        if (path is None or path.length < (6 if walk else 14) or
                path.length>min(236,s.Point(path.coords[0]).distance(s.Point(path.coords[-1]))*1.69) or
                path.difference(site.buffer(.2)).length>reach+1 or
                not check_grade(path,gradient,walk) or
                (k and (path.distance(target)<1 or path.intersection(union(chosen).buffer(5)).length>12))):
            candidates &= distance(ids==route[-1])>14
            continue
        chosen.append(path)
        occupied |= inside(path.buffer(step*.8))
        yield width*2, path


def courtyard_loop(branches, site, homes, obstacles, streets, gradient):
    """Join two blind ends around a row of homes when the shortcut is useful.

    A route starts on an earlier route (up to 1 cm rounding). Trace its
    ancestry in metres, so a nearby parallel run or two branches of the
    same junction cannot create a spurious little ring around a lawn.
    """
    axes = [path for _,_,path in branches]
    if len(axes)<2 or len(homes)<5 or site.area<15000:
        return
    parents = [None]
    for i,axis in enumerate(axes[1:],1):
        p = s.Point(axis.coords[0])
        j = int(np.argmin(s.distance(axes[:i],p)))
        if axes[j].distance(p)>.02:
            return
        parents.append((j,axes[j].project(p)))

    def ancestry(i, station):
        chain = {i:station}
        while parents[i] is not None:
            i,station = parents[i]
            chain[i] = station
        return chain

    def trace(chain, root, at):
        points = []
        for i,station in chain.items():
            stop = at if i==root else 0
            points.extend(ground['substring'](axes[i],station,stop).coords)
            if i==root:
                break
        return points

    corridor = union(axes)
    occupied = union([obstacles,streets.buffer(1.5)])
    anchors = s.point_on_surface(homes)
    candidates = []
    for i,a in enumerate(axes):
        tip = s.Point(a.coords[-1])
        if any(tip.distance(b)<7 for j,b in enumerate(axes) if i!=j):
            continue
        first = ancestry(i,a.length)
        # Prefer continuing straight at a free end. A T junction at
        # the receiving end is possible only away from another corner.
        for j,b in enumerate(axes):
            if i==j or b.distance(tip)>66:
                continue
            t = b.project(tip)
            stations = [b.length]
            if 12<t<b.length-12:
                stations.append(t)
            for station in stations:
                end = b.interpolate(station)
                link = s.LineString(np.round([tip.coords[0],end.coords[0]],2))
                gap = link.length
                if not 12<=gap<=66 or not site.contains(link.buffer(3)):
                    continue
                second = ancestry(j,station)
                root = next(k for k in first if k in second)
                at = min(first[root],second[root])
                path = trace(first,root,at)+trace(second,root,at)[::-1]
                detour = s.LineString(path).length
                if detour<gap*1.9 or detour-gap<70:
                    continue
                loop = s.Polygon(path)
                if loop.area<620 or not loop.is_valid or not s.contains(loop,anchors).any():
                    continue
                # Reject sharp reversals, parallel double paving and
                # cuts across another lane or a public reservation.
                if (link.distance(occupied)<2.13 or not check_grade(link,gradient,False) or
                        ground['substring'](link,5,gap-5).distance(corridor)<3.6):
                    continue
                before = np.subtract(tip.coords[0],a.interpolate(-6).coords[0])
                after = np.subtract(end.coords[0],b.interpolate(max(0,station-6)).coords[0])
                delta = np.diff(link.coords,axis=0)[0]/gap
                if before@delta < -1.6 or after@delta > 1.6:
                    continue
                score = detour-1.6*gap+3*((before-after)@delta)
                candidates.append((score,link,detour))
    if candidates:
        _,link,detour = max(candidates,key=lambda row:row[0])
        return link,round(detour,1)


def smooth(line, obstacles, radius):
    for tolerance in (3.3,1.8,.7):
        coords = np.array(line.simplify(tolerance).coords)
        rows = [coords[0]]
        for a,b,c in zip(coords,coords[1:],coords[2:]):
            ab,bc = np.linalg.norm(a-b),np.linalg.norm(c-b)
            cut = min(6,.43*ab,.43*bc)
            if cut<.5:
                rows.append(b)
                continue
            p,q = b+(a-b)*cut/ab,b+(c-b)*cut/bc
            rows.extend([p,.25*(p+2*b+q),q])
        path = s.LineString(np.round([*rows,coords[-1]],2))
        if path.is_simple and path.distance(obstacles)>radius+.18:
            return path
    return None


def grade_grid(file):
    samples = np.fromfile(file,dtype='<i2').reshape(3200,3000)
    z,x = np.gradient(samples.astype(float)/50,5)
    gradient = np.hypot(x,z)
    gradient[samples==-32768] = np.inf
    return gradient


def check_grade(path, gradient, walk):
    dense = s.get_coordinates(s.segmentize(path,2.4))
    i,j = np.rint((dense+[6500,9500])/5).astype(int).T
    return gradient[j,i].max() < (.30 if walk else .155)


def local_walk(site, roofs, streets, obstacles, gradient):
    # In a narrow plot the grid may not admit even one sample between
    # two walls. Try a short, exact sidewalk-to-entrance segment instead.
    links = []
    for roof in roofs:
        for segment in s.get_parts(streets):
            link = s.shortest_line(segment,roof)
            if not 5<link.length<46:
                continue
            pts = [link.coords[0],link.interpolate(-1.6).coords[0]]
            path = s.LineString(np.round(pts,2))
            if (path.distance(obstacles)>1 and path.intersection(site).length>2 and
                    check_grade(path,gradient,True)):
                links.append(path)
    if links:
        return min(links,key=lambda l:l.length)


def missing(lines, residential, streets, building, blocked, reserves, gradient):
    """Retain mapped gaps only. Tile seams and sub-metre duplicates are not new roads."""
    found = []
    for kind,line in lines:
        if not len(residential.query(line)):
            continue
        window = line.envelope.buffer(15)
        nearby_sites = buffered(residential,window,2)
        for seg in s.get_parts(line.intersection(nearby_sites)):
            if seg.length<9:
                continue
            extent = seg.envelope.buffer(8)
            existing = buffered(streets,extent)
            if seg.difference(existing.buffer(1.7)).length<8:
                continue
            foot = kind=='path'
            width = 2 if foot else 3.6
            obstacles = union([buffered(t,extent) for t in (building,blocked,reserves)])
            pieces = seg.difference(existing).difference(obstacles.buffer(width/2+.4))
            for piece in s.get_parts(pieces):
                if (piece.length>=8 and piece.distance(existing)<.1 and
                        piece.difference(existing.buffer(3)).length>6 and
                        check_grade(piece,gradient,foot)):
                    found.append(('osm-'+kind,width,s.LineString(np.round(piece.coords,2))))
    return found


def entrance_fans(routes, motors, keep_out, island, gradient):
    """Round out the kerb end of a near-perpendicular motor approach.

    The fan reaches a little into the public carriageway. The terrain
    bake subtracts that carriageway, so both finishes share one edge.
    """
    result = []
    for i,(kind,width,axis) in enumerate(routes):
        if kind!='drive' or axis.length<15:
            continue
        start = s.Point(axis.coords[0])
        matches = motors.query(start,predicate='dwithin',distance=.05)
        if not len(matches):
            continue
        road = s.union_all(motors.geometries[matches])
        shoulder = axis.interpolate(6)
        if shoulder.distance(road)<4.4:
            continue
        direction = np.subtract(shoulder.coords[0],start.coords[0])
        if np.linalg.norm(direction)<5.9:
            continue
        forward = direction/np.linalg.norm(direction)
        right = np.array([-forward[1],forward[0]])
        # A splayed mouth, narrowing to the normal width after 4 m.
        side = [(-2.6,2.1),(.2,1.48),(1.2,.65),(2.5,.18),(4,-.14)]
        profile = [(d,width/2+t) for d,t in side]
        profile += [(d,-width/2-t) for d,t in reversed(side)]
        points = np.round([start.coords[0]+d*forward+t*right for d,t in profile],2)
        patch = s.Polygon(points)
        if (not island.covers(patch) or not check_grade(patch.exterior,gradient,False) or
                not road.buffer(.06).covers(s.LineString([points[0],points[-1]])) or
                any(len(t.query(patch,predicate='dwithin',distance=.17)) for t in keep_out)):
            continue
        result.append([i,points.tolist()])
    return result


def plan(args):
    routing = {'streets':[]}
    (island,street,_,_,_,building,home,_,special,_,_,_,compounds,_,_) = ground['masks'](args,routing)
    gradient = grade_grid(args.grade)
    lines, gates, reserves, hashes = survey(args.cache,island)
    blocks = read(GEO/'residential-blocks.json')['blocks']
    guides = {b['block']:b for b in read(ROOT/'tools/data/residential-lane-guides.json')['sites']}
    parcels = [polygon([b['ring'], *b.get('holes',[])]) for b in blocks]
    limits = s.STRtree(parcels)
    # Housing clusters beyond known parcels are kept separate. Never put a
    # new line through an adjacent private estate to provide a gate.
    groups = []
    for geom in compounds.geometries:
        left = geom.difference(buffered(limits,geom.envelope.buffer(5),1))
        for site in parts(left,1250):
            if len(nearby(home,site))>=3:
                groups.append(site)
    sites = [*parcels,*groups]
    blocked = routing['blocked']
    actual = missing(lines,s.STRtree(sites),street,building,blocked,reserves,gradient)
    local = [g for kind,g in routing['streets'] if kind<=1]
    drive = [g for kind,g in routing['streets']]
    # Never use a path or steps as the root of a vehicle branch.
    for kind,width,path in actual:
        if kind!='osm-path':
            drive.append(path.buffer(width/2))
            local.append(drive[-1])
    motors, preferred = s.STRtree(drive), s.STRtree(local)
    fixed = s.STRtree([p.buffer(w/2) for _,w,p in actual])
    print('survey',len(hashes),len(lines),len(gates.geometries),len(actual),'additional groups',len(groups),flush=True)
    records, found = [], list(actual)
    for index,site in enumerate(sites):
        extra = index>=len(blocks)
        window = site.envelope.buffer(48)
        homes = nearby(home,site)
        name = f'cluster-{index-len(blocks):04d}' if extra else f'block-{index:03d}'
        row = dict(id=name,centre=np.round(s.get_coordinates(site.centroid)[0]).astype(int).tolist(),
                   homes=len(homes),area=round(site.area))
        if not extra:
            row.update(kind=blocks[index]['kind'],name=blocks[index].get('name',''))
        records.append(row)
        # Some parcels have unclassified roof uses. Keep mapped streets there
        # and infer pedestrian-only links if there are physical buildings.
        roofs = homes if len(homes)>1 else nearby(building,site)
        roads = buffered(street,window)
        surveyed = buffered(fixed,window)
        row['existingM2'] = round(site.buffer(-3).intersection(roads.union(surveyed)).area)
        if not len(roofs) and index not in guides:
            row['mode'] = 'no-roofs'
            continue
        if site.difference(buffered(special,window)).area < site.area*.25:
            row['mode'] = 'authored'
            continue
        roads = roads.union(surveyed)
        local_road = buffered(preferred,window)
        motor = buffered(motors,window)
        side = buffered(routing['sidewalks'],window)
        fixed_land = buffered(blocked,window)
        adj = union(nearby(limits,window)).difference(site)
        reserves_here = buffered(reserves,window)
        buildings = buffered(building,window)
        obstacles = union([fixed_land, buildings, reserves_here, window.difference(island), adj])
        if site.difference(obstacles).area < 70:
            row['mode'] = 'protected'
            continue
        entrances = nearby(gates,site.buffer(8))
        row['nearGates'] = len(entrances)
        small = extra or site.area < 12000
        start = len(found)
        if index in guides:
            # A surveyed connection may run along the rim of a second
            # parcel, but must still clear all buildings and protected uses.
            guard = union([fixed_land,buildings,reserves_here,window.difference(island)])
            for kind,width,points in guides[index]['routes']:
                line = s.LineString(points)
                if (not site.intersects(line) or line.distance(guard)<width/2+.1 or
                        not check_grade(line,gradient,kind=='walk')):
                    raise ValueError(f'Check clearance at {name}, {points[0]}')
                found.append((kind,width,line))
            row.update(mode='guided',first=start,count=len(found)-start,capture=guides[index]['originalCapture'],
                       length=round(sum(p.length for _,_,p in found[start:]),1))
            if 'frontage' in guides[index]:
                edge = guides[index]['frontage']
                field = s.Polygon(edge['ring'])
                if (not field.is_valid or not island.covers(field) or field.intersects(reserves_here)
                        or not field.intersects(site) or found[start][0]!='drive'):
                    raise ValueError(f'Check street frontage at {name}')
                row['frontage'] = edge
            continue
        for walk in (False,True):
            if not walk and (len(homes)<2 or motor.is_empty or
                    (row['existingM2']>site.area*.04 and
                     s.distance(homes,motor).max()<25)):
                continue
            if walk and (len(found)>start or roads.is_empty):
                continue
            safe = obstacles
            if not walk:
                # A driver cannot enter through a footway or a central reservation.
                safe = union([safe,side,roads.difference(motor.buffer(.12))])
            if not safe.is_valid:
                safe = safe.buffer(0)
            for width,path in network(site,roofs,safe,roads.union(side) if walk else roads,
                                      motor,local_road,entrances,small,walk,gradient):
                found.append(('walk' if walk else 'drive',width,path))
        if start==len(found) and not roads.is_empty and not extra:
            foot = local_walk(site,roofs,roads.union(side),obstacles,gradient)
            if foot is not None:
                found.append(('walk',1.64,foot))
        # Restrict estimated rings to known plots with an existing
        # access. Block 564 includes a redevelopment site.
        if (not extra and index!=564 and len(found)>start and found[start][0]=='drive'):
            join = courtyard_loop(found[start:],site,homes,obstacles,roads.union(side),gradient)
            if join is not None:
                link, detour = join
                row.update(loop=len(found),previousRun=detour)
                found.append(('drive',3.6,link))
        batch = found[start:]
        if batch:
            row.update(mode=batch[0][0], first=start, count=len(batch),
                       length=round(sum(p.length for _,_,p in batch),1))
        else:
            row['mode'] = 'existing' if row['existingM2']>20 else 'constrained'
        if index%100==0:
            print(index,len(found),flush=True)
    no_pad = [i for i,(kind,width,p) in enumerate(found)
              if kind=='drive' and (len(reserves.query(s.Point(p.coords[-1]),predicate='dwithin',distance=9))
                                    or len(street.query(s.Point(p.coords[-1]),predicate='dwithin',distance=2)))]
    entries = entrance_fans(found,motors,(building,blocked,reserves,routing['sidewalks']),island,gradient)
    print('entries',len(entries),'loops',sum('loop' in b for b in records))
    data = dict(snapshot=SNAPSHOT,source='© OpenStreetMap contributors via OpenFreeMap',
                licence='https://opendatacommons.org/licenses/odbl/1-0/',
                sourceSHA256=hashlib.sha256(args.source.read_bytes()).hexdigest(),
                tiles=hashes, blocks=records, noPad=no_pad, entries=entries,
                routes=[[kind,w,np.round(p.coords,2).tolist()] for kind,w,p in found])
    args.output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    for rows in (records[:len(parcels)],records[len(parcels):]):
        print(Counter(r['mode'] for r in rows))
    for label in sorted({k for k,_,_ in found}):
        lengths = [p.length for k,_,p in found if k==label]
        print(label,len(lengths),round(sum(lengths)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('source','authored','ground','surfaces','grade','cache'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--output',type=Path,default=ROOT/'tools/data/residential-lanes.json')
    plan(parser.parse_args())

