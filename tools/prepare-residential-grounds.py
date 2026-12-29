# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Bake walkable courtyard surfaces on the same grid as the streamed city.

Inputs are the checked city volumes, the authored obstacle export from
check-island-footprints.mjs, export-residential-frontage-masks.mjs and
export-residential-surfaces.mjs.
The new layer is visual only. It never relocates a house or adds a traffic way.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import shapely as s
from shapely.ops import substring

from residential_alleys import alley_index, load_villages

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT/'public/geo'
SRC = ROOT/'src'
STEP = .02  # 1080 metres fits uint16 at 2 cm
EMPTY = s.Polygon()


def read(path):
    return json.loads(Path(path).read_bytes())


OLD_TOWN = [s.box(*bounds) for bounds in read(GEO/'residential-blocks.json')['protectedOldTownBounds']]
TRACED = load_villages()
VILLAGE_PATHS = alley_index(TRACED)
VILLAGE_WALKS = alley_index(TRACED, 'walk')
VILLAGE_DRIVES = alley_index(TRACED, 'drive')
VILLAGE_TRACKS = alley_index(TRACED, 'track')
# One street can cross a ground tile boundary. Register its clip in each
# affected cell but emit its lanes and building setbacks only once.
VILLAGES = defaultdict(list)
for record in TRACED:
    for cell in record.get('groundCells', [record['cell']]):
        VILLAGES[cell].append(record)


def polygon(rings):
    p = s.Polygon(rings[0], rings[1:])
    return p if p.is_valid else p.buffer(0)


def around(geom, distance):
    buffered = geom.buffer(distance, quad_segs=2, join_style='mitre', mitre_limit=1.6)
    if not buffered.is_valid:
        buffered = union(parts(s.make_valid(buffered)))
    return buffered


def union(rows):
    if not len(rows):
        return EMPTY
    return s.union_all(rows)


def parts(geom, area=0):
    rows = s.get_parts(s.get_parts(geom))
    return rows[s.area(rows) > area]


def nearby(tree, window):
    ids = np.sort(tree.query(window, predicate='intersects'))
    return tree.geometries[ids]


def clipped(tree, window):
    return parts(s.intersection(nearby(tree, window), window))


def as_line(flat):
    return s.LineString(np.asarray(flat).reshape(-1, 2))


def street_index(access=None):
    streets, sidewalks = [], []
    for row in read(SRC/'mapped-street-sidewalks.json'):
        sidewalks.append(around(as_line(row['record'][3:]), 1.05))
    fronts = defaultdict(list)
    for f in read(SRC/'street-frontage-survey.json')['frontages']:
        fronts[f['way']].append(f)
    for file in ('island-road-survey.json', 'neighborhood-road-survey.json'):
        for way in read(SRC/file)['ways']:
            if way['layer'] or way['flags'] & 3:
                continue
            line = s.LineString(way['points'])
            half = way['width']/2
            streets.append(around(line, half))
            if access is not None and 0 <= way['kind'] <= 3:
                access.append((way['kind'], streets[-1]))
            for f in fronts[way['id']]:
                st = sorted(line.project(s.Point(f[k])) for k in ('from','to'))
                band = half + .18 + sum(w for _, w in f['bands'])
                sidewalks.append(substring(line,*st).buffer(band, cap_style='flat'))
    base = GEO/'street-stream'
    manifest = read(base/'manifest.json')
    widths = [1.6, 3.6, 5.4, 7.7, 10.5, 13.6, 18]
    widths_by_row = {}
    for source, points, width in read(SRC/'island-passage-lanes.json'):
        if width:
            row = source if points is None else source[:3] + [v for point in points for v in point]
            widths_by_row[tuple(row)] = width
    for file in [manifest['core'], *[t['file'] for t in manifest['tiles']]]:
        for kind,flags,layer,*xz in json.loads(gzip.decompress((base/file).read_bytes())):
            if layer or flags & 3 or not -1 <= kind <= 5 or len(xz) < 4:
                continue
            width = widths_by_row.get((kind, flags, layer, *xz), widths[kind+1])
            streets.append(around(as_line(xz), width/2))
            if access is not None and 0 <= kind <= 3:
                access.append((kind, streets[-1]))
    return s.STRtree(streets), sidewalks


def footprints(path, island):
    buildings, homes = [], []
    for row in read(path)['bodies']:
        item = row['volume']
        if item.get('base',0) or not item['rings']:
            continue
        p = polygon(item['rings'])
        if p.is_empty or not island.intersects(p):
            continue
        buildings.append(p)
        if item.get('use') == 1 and p.area > 36:
            homes.append(p)
    return buildings, homes


def footprint_digest(homes, ids):
    # A single ordered digest binds every entrance to its original polygon.
    h = hashlib.sha256()
    for i in ids:
        h.update(s.to_wkb(homes[i].normalize(), byte_order=1))
    return h.hexdigest()


def retired_survey_fronts():
    # A door can disappear only with its original ground ring. Case numbers
    # are local to each survey and are independent of the latest export order.
    rows = read(ROOT/'tools/data/residential-retired-fronts.json')
    removed = {(site, case) for site in ('alley', 'coast')
               for case, _, use, parts in read(ROOT/f'src/island-{site}-reviews.json')
               if use == 1 and not parts}
    fronts = {}
    for row in rows:
        site, = set(row) - {'front'}
        fronts[row['front']] = (site, row[site])
    if len(fronts) != len(rows) or not set(fronts.values()) <= removed:
        raise ValueError('Unverified frontage retirement')
    return fronts


def revised_fronts(fronts):
    # The source file uses immutable survey IDs. Dongdu's 8846 was an
    # inferred building over both carriageways. At the curved building, keep
    # the curb link and centre of 1063 on the shorter wall.
    withdrawn = retired_survey_fronts()
    result = []
    for row in fronts:
        # 6566 was the inferred residence beneath Guomao's north wing.
        # 242 was on the driveway and planted strip north of the Gaoqi Dao roof.
        if row[0] in (8846, 6566, 242) or row[0] in withdrawn:
            continue
        if row[0] == 1063:
            row = [1063, [-3048.53, -5868.39], [-3047.47, -5872.11], *row[3:]]
        result.append(row.copy())
    return result


def residential_input(path, kind, city_sha, homes):
    """Keep surveyed coordinates in their original export, remap only household ids."""
    raw = path.read_bytes()
    config = json.loads(raw)
    if config['sourceSHA256'] != city_sha:
        revision = read(ROOT/'tools/data/residential-revision.json')
        if (revision['previous'] != config['sourceSHA256'] or revision['current'] != city_sha
                or hashlib.sha256(raw).hexdigest() != revision[kind]):
            raise ValueError(f'Review {path} against the matching building export')
        if kind == 'links':
            moved = dict(revision['moved'])
            fronts = config['fronts'] = revised_fronts(config['fronts'])
            for row in fronts:
                row[0] = moved.get(row[0], row[0])
            if footprint_digest(homes, [r[0] for r in fronts]) != revision['footprints']:
                raise ValueError('Residential frontage no longer matches its reviewed footprint')
    if kind == 'links':
        ids = set()
        for i, left, right, *_ in config.get('fronts', []):
            if i in ids or not 0 <= i < len(homes):
                raise ValueError(f'Invalid or duplicate residential frontage {i}')
            ids.add(i)
            # Façade endpoints are rounded to centimetres in both axes.
            if any(s.Point(p).distance(homes[i].boundary) > .008 for p in (left, right)):
                raise ValueError(f'Residential frontage off wall {i}')
    return config


def masks(args, routing=None):
    streets, fixed = street_index(routing['streets'] if routing is not None else None)
    sidewalk_count = len(fixed)
    surfaces = read(args.ground)
    if not surfaces.get('localStreets') or not surfaces.get('protectedCourts'):
        raise ValueError('Re-export courtyard and street masks with export-residential-frontage-masks.mjs')
    local = [polygon([ring]) for ring in surfaces['localStreets']]
    streets = s.STRtree([*streets.geometries,*local])
    fixed.extend(polygon([p]) for p in surfaces['protectedCourts'])
    static = read(args.surfaces)
    def unpack(key):
        triangles = s.polygons(np.asarray(static[key],dtype=float).reshape(-1,3,2)*.01)
        return triangles[s.area(triangles)>.015]
    fixed.extend(unpack('built'))
    fixed.extend(s.buffer(unpack('ballast'),1.8,quad_segs=1))
    clearance = s.STRtree(unpack('clear'))
    fine = {(x,z):step for x,z,step in static['fine']}
    for site in surfaces['sports']:
        fixed.extend(polygon([p]) for p in site['rings'] if len(p) >= 3)
    for site in surfaces['pavement']:
        fixed.append(union([s.Polygon(p) for p in site['triangles'] if s.Polygon(p).area > 1e-6]))
    for row in read(args.authored):
        if row['height']-row['terrain'] > 1.5:
            fixed.append(polygon(row['rings']))
    for water in read(GEO/'inland-water.json')['water']:
        for ring in water['rings']:
            fixed.append(around(polygon([np.asarray(ring).reshape(-1,2)]), 1.5))
    # Preserve the measured gates, fences, crossings and pavement in earlier work.
    for file in read(SRC/'residential-frontage-index.json').values():
        for kind, rings in read(GEO/'residential-frontage'/file):
            if kind in ('wall', 'fence', 'hedge'):
                fixed.append(around(s.LineString(rings[0]), .38))
            else:
                fixed.append(polygon(rings))
    districts = read(GEO/'residential-blocks.json')
    mapped, derived = [], []
    recorded = s.STRtree([polygon([b['ring'], *b.get('holes',[])])
                          for b in districts['blocks'] if b['kind']=='mapped'])
    for block in districts['blocks']:
        site = polygon([block['ring'], *block.get('holes', [])])
        (derived if block['kind']=='road-supported' else mapped).append(site)
        for ring in block.get('holes',[]):
            hole = polygon([ring])
            if block['kind']=='road-supported':
                # candidate_parcels subtracts mapped.buffer(2), then insets
                # both plots by 1.6 m. That 5.2 m gap is a partition of the
                # same housing land, not a reservation on the inner plot.
                inside = recorded.query(hole,predicate='contains')
                # Account for the 0.5 m source grid and simplified corners.
                if any(hole.covers(p.buffer(4)) and p.buffer(6.5).covers(hole)
                       for p in recorded.geometries[inside]):
                    continue
            fixed.append(hole)
    survey = read(ROOT/'tools/data/residential-courts.json')
    special = [polygon([p]) for p in survey['sites'].values()]
    mapped.extend(special)
    special.extend(polygon([p]) for p in survey['neighbourSites'].values())
    lanes = [around(s.LineString(points), width/2) for width,points in survey['lanes']]
    walks = [s.LineString(points).buffer(width/2,quad_segs=2) for width,points in survey['walks']]
    forecourts = [polygon([p]) for p in survey['forecourts']]
    island = polygon([read(GEO/'islands.json')['xiamen']]).buffer(-3)
    buildings, homes = footprints(args.source, island)
    # Decide membership before tiling. A compound with its third house across
    # a tile boundary must not disappear on the side with only two houses.
    buffered = s.buffer(homes,10,quad_segs=1,join_style='mitre',mitre_limit=1.35)
    groups = parts(union(buffered))
    n = s.STRtree(homes).query(groups,predicate='intersects')[0]
    clusters = groups[(s.area(groups)>850) & (np.bincount(n,minlength=len(groups))>=3)]
    if routing is not None:
        # Gates can meet a public sidewalk. Walls, custom streets, railway
        # ballast and authored private courts are never traversable.
        routing['blocked'] = s.STRtree([*fixed[sidewalk_count:], *OLD_TOWN, *local, *special])
        routing['sidewalks'] = s.STRtree(fixed[:sidewalk_count])
    indexes = [s.STRtree(arr) for arr in (fixed, mapped, derived, buildings, homes, lanes,
                                          special, walks, forecourts, groups, clusters)]
    return island, streets, *indexes, clearance, fine


def paths(houses, road, bounds):
    # Kruskal forest with walking access to the street as a shared root.
    # Work locally: do not cut long shortcuts across a block, lake or school.
    anchors = [*houses, road]
    graph = s.STRtree(anchors)
    i,j = graph.query(houses, predicate='dwithin', distance=44)
    i,j = i[i<j],j[i<j]
    gap = s.distance(graph.geometries[i],graph.geometries[j])
    root = len(houses)
    costs = np.where(j==root, gap*.71, gap)
    leaders = list(range(root+1))
    def find(k):
        while leaders[k] != k:
            leaders[k] = leaders[leaders[k]]
            k = leaders[k]
        return k
    links = []
    s.prepare(bounds)
    for k in np.lexsort((j,i,costs)):
        a,b = int(i[k]),int(j[k])
        u,v = find(a),find(b)
        if u == v or (b!=root and gap[k]>30):
            continue
        line = s.shortest_line(anchors[a], anchors[b])
        if gap[k] > 4 and not bounds.covers(line):
            continue
        leaders[u] = v
        if gap[k] > .2:
            links.append(around(line, 1.46 if b==root else 1.06))
    return union(links)


def terrain_grid(west, north, size, fine):
    # Split once offline along the same diagonals as elevationField. On a
    # slope a flat polygon drawn at its centre sinks through the street.
    x,z = np.meshgrid(np.arange(west//25*25, west+size,25),
                      np.arange(north//25*25, north+size,25))
    co = np.column_stack((x.ravel(),z.ravel()))
    steps = np.array([fine.get(tuple(p),25) for p in co])
    tris = []
    for step in np.unique(steps):
        offsets = np.arange(0,25,step)
        subcells = np.array([(i,j) for i in offsets for j in offsets])
        base = (co[steps==step,None,:]+subcells).reshape(-1,1,2)
        tris.extend([base+[[0,0],[0,step],[step,0]],base+[[step,0],[0,step],[step,step]]])
    return s.STRtree(s.polygons(np.concatenate(tris)))


def triangulate(geom, grid, origin, seam=None):
    # All surfaces share the same 2 cm lattice at borders and tile seams.
    def filter_parts(shape, threshold):
        if seam is None:
            return parts(shape,threshold)
        # A clipped lane corner may be smaller than the normal dust
        # threshold on just one side of the tile edge. Keep that corner.
        rows = parts(shape)
        return rows[(s.area(rows)>threshold) | s.intersects(rows,seam)]
    polys = filter_parts(s.set_precision(geom, STEP), .08)
    if not len(polys):
        return [], []
    a,b = grid.query(polys, predicate='intersects')
    pieces = filter_parts(s.intersection(polys[a],grid.geometries[b],grid_size=STEP), .003)
    triangles = s.get_parts(s.constrained_delaunay_triangles(pieces))
    xy = s.get_coordinates(triangles).reshape(-1,4,2)[:,:3]
    return encode_triangles(xy, origin)


def encode_triangles(xy, origin):
    xy = np.rint((xy-origin)/STEP).astype(np.int32)
    ab, ac = xy[:,1]-xy[:,0],xy[:,2]-xy[:,0]
    cross = ab[:,0].astype(np.int64)*ac[:,1]-ab[:,1].astype(np.int64)*ac[:,0]
    xy[cross>0] = xy[cross>0,::-1]
    xy = xy[cross!=0].reshape(-1,2)
    assert np.all((0<=xy) & (xy<65536))
    packed = (xy[:,0].astype(np.int64)<<16) | xy[:,1]
    coords, index = np.unique(packed,return_inverse=True)
    return np.column_stack((coords>>16,coords&65535)).ravel().tolist(), index.ravel().tolist()


def planting(gardens, streets, origin, size, clearance, keep_clear=EMPTY):
    # Sample inside each bed. Reserve corners and leave the entrance paths open.
    beds = parts(gardens, 14)
    insets = parts(s.buffer(beds,-1.34,quad_segs=1), 2)
    trees, edges, taken = [], [], set()
    for patch in insets:
        ring = patch.exterior
        count = int(ring.length/11)
        sites = [patch.representative_point()] if count<3 else [
            ring.interpolate((i+.5)/count,normalized=True) for i in range(count)]
        # A second, less regular group of shade trees within deep beds.
        # Narrow setbacks and the centres of open lawns stay clear.
        if patch.area > 155:
            for core in parts(patch.buffer(-5.4,quad_segs=1),9):
                inner = core.exterior
                count = int(inner.length/15)
                if count<3:
                    sites.append(core.representative_point())
                else:
                    sites.extend(inner.interpolate((j+.2)/count,normalized=True)
                                 for j in range(count) if j%5!=1)
        for p in sites:
            x,z = p.x-origin[0],p.y-origin[1]
            if not (0 <= x < size and 0 <= z < size):
                continue
            bucket = int(p.x//4.2),int(p.y//4.2)
            if any((bucket[0]+u,bucket[1]+v) in taken for u in (-1,0,1) for v in (-1,0,1)):
                continue
            taken.add(bucket)
            trees.append((round(x/STEP),round(z/STEP)))
    if not keep_clear.is_empty:
        # Keep the whole 27 cm granite rim on the planting side of a
        # parking bay or footway, including the 2 cm quantisation allowance.
        beds = parts(s.difference(beds,keep_clear.buffer(.22,quad_segs=3)),14)
    for patch in beds:
        if not patch.intersects(streets):
            continue
        points = list(patch.exterior.coords)
        for a,b in zip(points,points[1:]):
            length = np.hypot(a[0]-b[0],a[1]-b[1])
            if length<8 or not streets.covers(s.LineString([a,b])):
                continue
            # A low granite rim follows the planting, never a solid invented enclosure.
            ends = np.array([a,b])-origin
            if ends.min()<=0 or ends.max()>=size:
                continue
            edges.extend(np.rint(ends.ravel()/STEP).astype(int).tolist())
    if trees:
        coords = np.array(trees)
        hits,_ = clearance.query(s.points(coords*STEP+origin),predicate='dwithin',distance=.55)
        trees = np.delete(coords,np.unique(hits),axis=0).tolist()
    if edges:
        coords = np.array(edges).reshape(-1,2,2)
        hits,_ = clearance.query(s.linestrings(coords*STEP+origin),predicate='dwithin',distance=.16)
        edges = np.delete(coords,np.unique(hits),axis=0).ravel().tolist()
    return trees,edges


def street_frontages(routes, blocks):
    """Digitised setbacks, with parking on the right of the first lane.

    Work in distance along the lane, not in tile coordinates. A break in
    the parking run leaves room for trees and walks from the public kerb.
    """
    courts, bays, joints = [], [], []
    for block in blocks:
        edge = block.get('frontage')
        if not edge:
            continue
        field = s.Polygon(edge['ring'])
        courts.append(field)
        _,width,points = routes[block['first']]
        axis = s.LineString(points)
        for start,end in edge['runs']:
            if not 0<=start<end<=axis.length:
                raise ValueError(f"Check parking run at {block['id']}")
            run = substring(axis,start,end)
            bay = run.buffer(-width/2-5.3,single_sided=True,join_style='mitre').intersection(field)
            bays.append(bay)
            for t in np.linspace(start,end,round((end-start)/2.65)+1)[1:-1]:
                a = np.asarray(axis.interpolate(t).coords[0])
                tangent = np.subtract(axis.interpolate(t+.4).coords[0],axis.interpolate(t-.4).coords[0])
                right = np.array([tangent[1],-tangent[0]])/np.linalg.norm(tangent)
                seam = s.LineString([a+right*(width/2+.24),a+right*(width/2+5.06)])
                joints.append(seam.buffer(.085,cap_style='flat').intersection(bay))
    return courts,bays,joints


def doorstep(front):
    """Map a measured façade segment to a pedestrian landing, path and verge."""
    _, left, right, kerb, half = front
    a,b,end = np.asarray([left,right,kerb])
    start = (a+b)/2
    face = b-a
    across = face/np.linalg.norm(face)
    normal = np.array([across[1],-across[0]])
    depth = np.dot(end-start,normal)
    if depth<1 or half<1 or np.linalg.norm(face)<2:
        raise ValueError(f'Invalid residential threshold {front}')
    # Tuck behind the wall and the kerb, then cut to the actual edges in
    # build(). The narrowest part of the walk is 2.2 m wide.
    landing = s.Polygon([a-normal*.16,b-normal*.16,b+normal*2.35,a+normal*2.35])
    axis = s.LineString([start,end])
    walk = axis.buffer(1.1,quad_segs=2)
    tip = end+normal*.42
    throat = end-normal*min(depth*.5,2.4)
    mouth = s.Polygon([throat-across,throat+across,tip+2.25*across,tip-2.25*across])
    strip = union([walk,mouth,landing])
    if half>1.1:
        sides = across*half
        field = s.Polygon([start-sides,start+sides,tip+sides,tip-sides])
        return field.union(strip), strip, landing
    return strip, strip, landing


def village_access(routes, blocks):
    """Replace inferred drives and retain only explicitly confirmed street entries."""
    replaced, retained, entries = set(), set(), []
    for record in TRACED:
        spec = record.get('replacesInferredDrives')
        if not spec:
            continue
        block = next(b for b in blocks if b['id'] == spec['block'])
        start, count = block['first'], block['count']
        indices = range(start, start + count)
        gate = spec.get('gate')
        if (block['centre'] != spec['centre'] or block.get('frontage')
                or start != spec.get('first', start) or count != spec.get('count', count)
                or any(routes[i][0] != 'drive' for i in indices)
                or (gate and routes[start][2][:2] != gate[:2])):
            raise ValueError('Recheck inferred drives in ' + record['sample'])
        replaced.update(indices)
        if gate:
            retained.add(start)
            entries.append(s.LineString(gate).buffer(routes[start][1]/2, quad_segs=3))
    # The inferred drive in cluster-0076 continued through the apartment
    # building on OSM way 1580173221. Keep both open ends and never infer
    # a through road from the tree belt between these blocks.
    block = next((row for row in blocks if row['id'] == 'cluster-0076'), None)
    if block:
        i = block['first']
        kind, width, points = routes[i]
        if kind != 'drive' or points[0] != [-4350.17, -2315.99] or points[-1] != [-4338, -2375.89]:
            raise ValueError('Recheck the cluster-0076 gate alignment')
        edits = read(ROOT/'src/island-housing-adjustments.json')
        rings = next(out[0] for _, _, out, ref in edits if out and ref == '1580173221')
        apron = s.LineString(points).buffer(width/2, quad_segs=3)
        entries.append(apron.difference(polygon(rings).buffer(.32, join_style='mitre')))
        replaced.add(i)
        retained.add(i)
    return replaced, replaced - retained, entries


def lane_index(routes, no_pad, links, entries=(), blocks=(), fronts=(), sites=()):
    asphalt, paths, aprons, heads = [], [], [], []
    replaced = removed_entries = ()
    if blocks:
        replaced, removed_entries, asphalt = village_access(routes, blocks)
        paths.extend(VILLAGE_WALKS.geometries)
    for i,(kind,width,points) in enumerate(routes):
        if i in replaced:
            continue
        line = s.LineString(points)
        walking = kind in ('walk','osm-path')
        (paths if walking else asphalt).append(line.buffer(width/2,quad_segs=3))
        if not walking and i not in no_pad:
            heads.append((width,line))
    tree = s.STRtree(asphalt)
    for width,line in heads:
        end = s.Point(line.coords[-1])
        if len(tree.query(end,predicate='dwithin',distance=3))>1:
            continue
        # A flush granite landing at the last few metres of a cul-de-sac.
        # Do not place a turnaround on through routes or at a branch joint.
        axis = np.subtract(line.coords[-1],line.interpolate(-4.2).coords[0])
        direction = axis/np.linalg.norm(axis)
        p = np.array(line.coords[-1])
        pad = s.LineString([p-direction*4.2,p+direction*.75])
        aprons.append(pad.buffer(width/2+1.4,quad_segs=2))
    # Keep entry flares in the asphalt sheet, not on top of it. Add them
    # after classifying dead ends so they cannot suppress a landing.
    asphalt.extend(s.Polygon(points) for route,points in entries if route not in removed_entries)
    ties = [s.LineString(points).buffer(.9,quad_segs=2) for points in links]
    courts,bays,joints = street_frontages(routes,blocks)
    plots,walks,landings,court_paths = [],[],[],[]
    for row in fronts:
        lot,strip,landing = doorstep(row)
        plots.append(lot)
        walks.append(strip)
        landings.append(landing)
    for site in sites:
        lot = s.Polygon(site['ring'])
        plots.append(lot)
        for width,points in site['walks']:
            path = s.LineString(points).buffer(width/2,quad_segs=3)
            court_paths.append(path.intersection(lot))
    return tuple(s.STRtree(g) for g in (asphalt,paths,aprons,ties,courts,bays,joints,
                                         plots,walks,landings,court_paths))


def beds(space):
    planted = space.buffer(-1.78,quad_segs=1).buffer(1.78,quad_segs=2)
    return union(parts(planted,22)).simplify(.34)


def build(tile, size, data, access):
    (island,street,fixed,mapped,derived,building,home,lane,special,walk,forecourt,
     housing,compounds,clearance,fine) = data
    west,north = origin = np.multiply(tile['grid'],size)
    box = s.box(west,north,west+size,north+size)
    window = around(box,85)
    (drives,footways,stops,ties,setbacks,bays,joints,fronts,steps,landings,court_paths) = (
        union(clipped(index,window)) for index in access)
    patches = VILLAGES.get(tile['id'], [])
    worksite = union([s.Polygon(v['clearedGround']) for v in patches if 'clearedGround' in v])
    if not worksite.is_empty:
        # The former housing plots can still supply inferred drives and
        # footpaths. Only retain traced passages across the cleared area.
        drives = drives.difference(worksite)
        footways = footways.difference(worksite).union(union(clipped(VILLAGE_WALKS, worksite)))
        stops = stops.difference(worksite)
    surveyed_drives = union(clipped(VILLAGE_DRIVES, window))
    tracks = union(clipped(VILLAGE_TRACKS, window))
    if not surveyed_drives.is_empty:
        drives = drives.union(surveyed_drives)
    if not tracks.is_empty:
        footways = footways.union(tracks)
    corridors = union([drives,footways])
    houses = nearby(home,window)
    # Mapped compounds can have a large central garden. For inferred
    # boundaries stay close to actual homes. Outside either type only
    # connect existing clusters, not an isolated cottage or a park.
    plots = union(clipped(mapped,window))
    hoods = union(clipped(derived,window))
    group = union(clipped(housing,window))
    if group.is_empty and corridors.is_empty and ties.is_empty and fronts.is_empty:
        return None
    clusters = union(clipped(compounds,window))
    traced = union(clipped(special,window))
    courts = union([plots.intersection(around(group,36)), hoods.intersection(around(group,11)),
                    clusters,traced,around(corridors,2.1),ties,setbacks])
    if not worksite.is_empty:
        courts = courts.union(worksite)
    clearings = [v for v in patches if 'openGround' in v]
    clearing = union([s.Polygon(v['openGround']) for v in clearings])
    tree_pockets = [p for v in clearings for p in v['treePockets']]
    if not clearing.is_empty:
        courts = courts.union(clearing)
    if not courts.intersects(box) and not fronts.intersects(box):
        return None
    roads = union(clipped(street,window))
    original = union(clipped(lane,window))
    lanes = union([drives,original])
    obstacles = list(clipped(fixed,window))
    old_town = [p.intersection(window) for p in OLD_TOWN if p.intersects(window)]
    protection = s.union_all([*obstacles, *old_town],grid_size=.005).buffer(0)
    # Keep automatic courtyards, trees and paths outside the old town.
    # Only hand-traced passages may enter it. Retain the quay, water,
    # authored buildings and all other explicit exclusions.
    surveyed_walks = EMPTY
    if patches and old_town:
        town = union(old_town)
        surveyed_walks = union(clipped(VILLAGE_WALKS, town))
        surveyed_walks = surveyed_walks.difference(union(obstacles))
    footprints = union(clipped(building,window))
    # Keep 2 cm ground quantisation inside the newly surveyed wall edges.
    for village in TRACED:
        if not box.intersects(s.box(*village['reviewBounds'])):
            continue
        walls = [around(polygon(rings), .03) for row in village['corrections']
                 for rings in row.get('replacement', [])]
        footprints = footprints.union(union(walls))
    network = union([roads,lanes,footways]).buffer(0)
    # Carry the sidewalk across the gap between a set-back lot and the kerb.
    frontage = s.set_precision(around(courts,9),STEP)
    mouths = union(parts(roads.intersection(frontage)))
    fascia = union([around(roads,3.85),around(lanes,1.52)])
    border = courts.union(around(mouths,9).intersection(frontage))
    land = border.intersection(island).difference(protection)
    available = land.difference(footprints).difference(network)
    if not surveyed_walks.is_empty:
        surveyed_walks = surveyed_walks.intersection(island).difference(roads).difference(footprints)
    if available.intersection(box).area<18 and not fronts.intersects(box) and not surveyed_walks.intersects(box):
        return None
    homes = houses[s.intersects(houses,land)]
    # Keep the older entrance paths too. A new lane on the other side of a
    # block must not redirect a pedestrian connection across a protected site.
    bounds = around(land,1.3)
    connections = paths(homes,network,bounds)
    if not corridors.is_empty:
        connections = connections.union(paths(homes,union([roads,original]),bounds))
    connections = connections.difference(traced)
    # Warm entrance aprons, lighter stone on the street and a narrower
    # service path along the inside edge of large mapped courts.
    apron = around(footprints,2.85)
    interior = around(plots.union(hoods),-6.1)
    loop = around(interior.boundary,1.46) if not interior.is_empty else EMPTY
    # Leave an inner promenade only in sufficiently wide common space.
    # Narrow alleys keep their original width. Traced courts have their own axes.
    deep = available.difference(traced).buffer(-10.2,quad_segs=1)
    commons = union(parts(deep,210)).simplify(1.6)
    if not commons.is_empty:
        loop = loop.union(around(commons.boundary,1.48))
    walks = union(clipped(walk,window)).intersection(traced).buffer(0)
    plazas = union(clipped(forecourt,window)).intersection(traced)
    hard = union([apron,loop,connections,ties,around(roads,2.68),around(lanes,1.52),stops,
                  around(footways,.44),walks,plazas,bays])
    garden = beds(available.difference(hard)).intersection(available)
    if not fronts.is_empty:
        # Preserve the old street-connected sheet. A larger lot must not
        # change the inset of the previous garden, cutting off a doorstep
        # that was deliberately routed to that garden's paved perimeter.
        extension = fronts.intersection(island).difference(protection).difference(footprints)
        extension = extension.difference(network).difference(available)
        extra_beds = beds(extension.difference(hard)).intersection(extension)
        walks = walks.union(court_paths)
        plazas = plazas.union(landings)
        garden = garden.union(extra_beds).difference(steps).difference(court_paths)
        available = available.union(extension)
    # Grass and scattered trees replace the earlier housing court. Reserve
    # the observed paths and skip the inferred ornamental rims on this land.
    if not worksite.is_empty:
        garden = garden.difference(worksite)
    planted = garden
    if not clearing.is_empty:
        planted = garden.difference(clearing)
        grass = available.intersection(clearing)
        garden = planted.union(grass)
    path = available.difference(garden)
    # Cut the apron out of the other finishes. A separate coplanar ribbon
    # or a decal on the street would shimmer at oblique camera angles.
    stops = union(parts(path.intersection(stops).difference(around(roads,2)),3))
    if not bays.is_empty:
        # Share the pavement mesh with the sidewalk. No raised paint,
        # second coplanar surface, extra draw call or simulated traffic.
        fascia = fascia.difference(bays).union(joints)
    sidewalk = path.intersection(fascia).difference(stops)
    inner = path.difference(fascia).difference(stops)
    terracotta = EMPTY
    if not plazas.is_empty:
        terracotta = inner.intersection(plazas)
        inner = inner.difference(plazas)
    if not lanes.is_empty or not footways.is_empty:
        lanes = lanes.difference(roads).difference(protection).difference(footprints).intersection(island)
        footways = footways.difference(roads).difference(protection).difference(footprints).difference(lanes).intersection(island)
    if not tracks.is_empty:
        # Use the earth finish for observed construction tracks. Intersect
        # after clipping so road junctions and wall setbacks stay intact.
        earth = footways.intersection(tracks)
        terracotta = terracotta.union(earth)
        footways = footways.difference(earth)
    # Keep surveyed pedestrian paving visible even when the new lane solves
    # upstream miss a gate. The clay tiles keep their previous priority.
    promenade = footways.union(surveyed_walks) if not surveyed_walks.is_empty else footways
    if not walks.is_empty:
        promenade = union([promenade,inner.buffer(0).intersection(walks)])
        inner = inner.difference(walks)
    border_planting = around(network,7.8).union(around(footprints,5.6))
    if not clearing.is_empty:
        # Shade the grass around the visible stands of trees.
        pockets = s.union_all(s.buffer(s.points(tree_pockets), 7.5, quad_segs=3))
        shade = pockets.buffer(3, quad_segs=2).buffer(-3, quad_segs=2).simplify(.4)
        border_planting = border_planting.difference(clearing).union(shade.intersection(clearing))
    garden_front = garden.intersection(border_planting)
    garden_back = garden.difference(border_planting)
    outlines = [inner,sidewalk,garden_back,garden_front,lanes,terracotta,promenade,stops]
    grid = terrain_grid(west,north,size,fine)
    seam = box.boundary
    layers = [triangulate(g.intersection(box),grid,origin,
                          seam if k in (4,6,7) or fronts.intersects(seam) else None)
              for k,g in enumerate(outlines)]
    if not any(indices for coords,indices in layers):
        return None
    keep_clear = union([bays,steps,court_paths]) if not fronts.is_empty else bays
    trees,edges = planting(planted,around(network,8.5),origin,size,clearance,keep_clear)
    if not clearing.is_empty:
        inset = grass.buffer(-1.35)
        seen = [np.asarray(p) * STEP + origin for p in trees]
        for xy in tree_pockets:
            point = s.Point(xy)
            if not inset.contains(point) or not box.contains(point):
                continue
            if clearance.query(point, predicate='dwithin', distance=.57).size:
                continue
            if seen and np.min(np.linalg.norm(np.asarray(seen) - xy, axis=1)) < 4.3:
                continue
            seen.append(np.asarray(xy))
            trees.append(np.rint((np.asarray(xy)-origin)/STEP).astype(int).tolist())
    if edges and patches:
        # The rendered stone extends 13.5 cm to either side of the line.
        # Check the quantised packet, with 1.5 cm for grid rounding.
        coords = np.reshape(edges, (-1, 2, 2))
        runs = s.linestrings(coords * STEP + origin)
        hits, _ = VILLAGE_PATHS.query(runs, predicate='dwithin', distance=.15)
        for area in (clearing, worksite):
            if not area.is_empty:
                hits = np.union1d(hits, np.flatnonzero(s.dwithin(runs, area, .15)))
        edges = np.delete(coords, np.unique(hits), axis=0).ravel().tolist()
    return tile['id'],layers,trees,edges,round(available.intersection(box).area),round(garden.intersection(box).area)


def village_patch(base, current, origin, samples=None):
    """Preserve the other neighbourhoods in this cell, including their tree placement."""
    if base is None:
        # A first survey can extend paving into a previously unserved cell.
        key, old_layers = current[0], [([], []) for _ in current[1]]
        old_trees, old_edges = [], []
    else:
        key, old_layers, old_trees, old_edges = json.loads(gzip.decompress(base.read_bytes()))
    if key != current[0] or len(old_layers) != len(current[1]):
        raise ValueError('The supplied ground packet is for a different cell or layer layout')
    # A new survey can share a tile with an earlier one, as at Andou.
    # Limit the diff to the selected review areas, even if they overlap.
    regions = [s.box(*v['reviewBounds']) for v in VILLAGES.get(key, [])
               if not samples or v['sample'] in samples]
    if not regions:
        raise ValueError(f'No selected village for ground packet {key}')
    box = s.union_all(regions)

    def world(points):
        return np.reshape(points, (-1, 2)) * STEP + origin

    def layer(old, new):
        # Split only boundary triangles. Retain the original terrain subdivision
        # on each side so a long sloping wall has no floating pavement.
        triangles = []
        for inner, (xy, indices) in enumerate((old, new)):
            if not indices:
                continue
            points = world(xy)[np.reshape(indices, (-1, 3))]
            shapes = s.polygons(points)
            hit, inside = s.intersects(shapes, box), s.covered_by(shapes, box)
            triangles.extend(points[inside if inner else ~hit])
            clip = s.intersection if inner else s.difference
            cut = clip(shapes[hit & ~inside], box, grid_size=STEP)
            extra = s.get_parts(s.constrained_delaunay_triangles(parts(cut)))
            triangles.extend(s.get_coordinates(extra).reshape(-1, 4, 2)[:, :3])
        return encode_triangles(np.asarray(triangles), origin) if triangles else ([], [])

    def rims(flat, inner):
        lines = s.linestrings(world(flat).reshape(-1, 2, 2))
        clip = s.intersection if inner else s.difference
        sections = s.get_parts(clip(lines, box, grid_size=STEP))
        points = s.get_coordinates(sections[s.length(sections) > .15])
        return np.rint((points-origin)/STEP).astype(int).ravel()

    layers = [layer(a, b) for a, b in zip(old_layers, current[1])]
    outside = np.reshape(old_trees, (-1, 2))[~s.intersects(s.points(world(old_trees)), box)]
    candidates = np.reshape(current[2], (-1, 2))
    inside = candidates[s.within(s.points(world(candidates)), box)]
    neighbours = s.STRtree(s.points(world(outside)))
    close, _ = neighbours.query(s.points(world(inside)), predicate='dwithin', distance=4.2)
    trees = np.concatenate((outside, np.delete(inside, np.unique(close), axis=0)))
    edges = np.concatenate((rims(old_edges, False), rims(current[3], True)))
    return key, layers, trees.tolist(), edges.tolist(), 0, 0


def save(row, size, boundary_trees, dest):
    key,layers,candidates,edges,area,green = row
    gx,gz = map(int,key.split('_'))
    trees = []
    for x,z in candidates:
        if min(x,z,size/STEP-x,size/STEP-z) < 4.3/STEP:
            # Adjacent tiles share the planting bed but not the clipped ring.
            # Resolve duplicate crowns in a stable, serial order across seams.
            wx,wz = gx*size+x*STEP,gz*size+z*STEP
            u,v = int(wx//4.3),int(wz//4.3)
            if any((wx-a)**2+(wz-b)**2 < 4.25**2
                   for i in (u-1,u,u+1) for j in (v-1,v,v+1)
                   for a,b in boundary_trees.get((i,j),())):
                continue
            boundary_trees[u,v].append((wx,wz))
        trees.extend((x,z))
    payload = [key,layers,trees,edges]
    packed = gzip.compress(json.dumps(payload,separators=(',',':')).encode(),compresslevel=6,mtime=0)
    name = key+'-'+hashlib.sha256(packed).hexdigest()[:12]+'.json.gz'
    try:
        with (dest/name).open('xb') as f:
            f.write(packed)
    except FileExistsError:
        if (dest/name).read_bytes() != packed:
            raise ValueError(f'Conflicting residential packet {name}')
    stats = [area,green,
             len(trees)//2,len(edges)//4,sum(len(a)//2 for a,_ in layers),
             sum(len(i)//3 for _,i in layers),len(packed)]
    return key,name,stats


def extra_bounds(row, tile, size):
    # A mapped approach can lie hundreds of metres beyond the last ordinary
    # building in its tile. Plan streaming against both without promoting
    # the whole grid square to a near-detail area.
    points = np.concatenate([np.reshape(xy,(-1,2)) for xy,_ in row[1] if xy])
    origin = np.multiply(tile['grid'],size)
    lo = np.floor(points.min(0)*STEP+origin).astype(int)
    hi = np.ceil(points.max(0)*STEP+origin).astype(int)
    w,n,e,south = tile['bounds']
    if lo[0]<w or lo[1]<n or hi[0]>e or hi[1]>south:
        return [*lo.tolist(),*hi.tolist()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('authored',type=Path)
    parser.add_argument('ground',type=Path)
    parser.add_argument('surfaces',type=Path)
    parser.add_argument('--dest',type=Path,default=GEO/'residential-grounds')
    parser.add_argument('--index',type=Path,default=SRC/'residential/grounds-index.json')
    parser.add_argument('--lanes',type=Path,default=ROOT/'tools/data/residential-lanes.json')
    parser.add_argument('--links',type=Path,default=ROOT/'tools/data/residential-links.json')
    parser.add_argument('--first-pass',action='store_true',help='Skip the measured paving gap corrections')
    parser.add_argument('--workers',type=int,default=3)
    parser.add_argument('--village-base', type=Path, action='append',
                        help='Apply the reviewed patch over a prior ground packet, without changing indexes. Repeat for multiple cells.')
    parser.add_argument('--village-empty', action='append', default=[], metavar='CELL',
                        help='Start an explicitly selected patch in a cell with no prior ground packet.')
    parser.add_argument('--village', action='append', choices=[v['sample'] for v in TRACED],
                        help='Limit --village-base repairs to these surveys. Repeat to combine regions.')
    args = parser.parse_args()
    if args.village and not (args.village_base or args.village_empty):
        parser.error('--village requires a base or an empty cell')
    if args.village_empty and not args.village:
        parser.error('--village-empty requires --village')
    args.dest.mkdir(exist_ok=True,parents=True)
    manifest = read(GEO/'city-blocks/manifest.json')
    if hashlib.sha256(args.source.read_bytes()).hexdigest()!=manifest['sourceSHA256']:
        raise ValueError('Use the same volume export as prepare-city-blocks.py')
    data = masks(args)
    homes = data[6].geometries
    routes = residential_input(args.lanes, 'lanes', manifest['sourceSHA256'], homes)
    links = {} if args.first_pass else residential_input(
        args.links, 'links', manifest['sourceSHA256'], homes)
    access = lane_index(routes['routes'],set(routes['noPad']),links.get('links',[]),
                        routes.get('entries',[]),routes['blocks'],links.get('fronts',[]),
                        links.get('sites',[]))
    if args.village_base or args.village_empty:
        tiles = {t['id']: t for t in manifest['tiles']}
        size = manifest['cellMeters']
        # Match the full export's tree spacing across the Gaoqi seam, even
        # when the two input packets are passed in reverse order.
        boundary_trees = defaultdict(list)
        packets = {json.loads(gzip.decompress(base.read_bytes()))[0]: base
                   for base in args.village_base or []}
        for cell in args.village_empty:
            if cell in packets:
                raise ValueError(f'Conflicting bases for {cell}')
            packets[cell] = None
        if args.village:
            required = {key for key, rows in VILLAGES.items()
                        if any(v['sample'] in args.village for v in rows)}
            if required != packets.keys():
                raise ValueError(f'Selected surveys require ground packets {sorted(required)}')
        for cell, base in sorted(packets.items(), key=lambda pair: tiles[pair[0]]['grid']):
            tile = tiles[cell]
            current = build(tile, size, data, access)
            if current is None:
                raise ValueError(f'No residential surface generated for {cell}')
            patch = village_patch(base, current, np.multiply(tile['grid'], size), args.village)
            key, name, _ = save(patch, size, boundary_trees, args.dest)
            print(key, name, flush=True)
        return
    index,metrics,extents = {},[],{}
    boundary_trees = defaultdict(list)
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        rows = pool.map(lambda tile: build(tile,manifest['cellMeters'],data,access),manifest['tiles'])
        for tile,row in zip(manifest['tiles'],rows):
            if row:
                key,name,stats = save(row,manifest['cellMeters'],boundary_trees,args.dest)
                bounds = extra_bounds(row,tile,manifest['cellMeters'])
                if bounds:
                    extents[key] = bounds
                index[key] = name
                metrics.append(stats)
                print(key,*stats,flush=True)
    args.index.write_text(json.dumps(index,indent=2,sort_keys=True)+'\n')
    args.index.with_suffix('.extents.json').write_text(json.dumps(extents,sort_keys=True)+'\n')
    print('tiles',len(index),'m² garden-m² trees edges vertices triangles bytes')
    print('total',*np.sum(metrics,axis=0))
    print('max',*np.max(metrics,axis=0))


if __name__ == '__main__':
    main()
