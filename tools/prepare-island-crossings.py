"""Compile the measured surface junctions against the routed island carriageways.

The survey is in metres east/south of each centre. An arm gives the crossing
anchor, stripe length (0 if obscured), incoming and outgoing OSM ways, and
optional additional queuing lanes. A slip gives its way and, where visible,
a crossing anchor and stripe length. Never join unrelated levels by proximity.
"""
import json
import math
from pathlib import Path

import numpy as np
from shapely import LineString, MultiPoint, Point, Polygon, get_parts, set_precision, snap, union_all
from shapely.ops import substring
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
SURVEY = ROOT / 'tools/data/island-crossings.json'
WAYS = {w['id']: w for w in json.loads((ROOT / 'src/island-road-survey.json').read_text())['ways']}
OUT = ROOT / 'src/island-crossings.json'


def sections(way):
    """Match the 24 m strip stations, outward offsets and caps in scenery-streets."""
    assert not (way['flags'] & 1 or way['layer'] or way['kind'] < 2)
    src = np.array(way['points'])
    nodes = np.r_[0, np.cumsum(np.linalg.norm(np.diff(src, axis=0), axis=1))]
    path = LineString(src)
    steps = np.r_[np.concatenate([np.linspace(a, b, math.ceil((b-a)/24), endpoint=False)
                                  for a, b in zip(nodes, nodes[1:])]), nodes[-1]]
    points = np.array([path.interpolate(s).coords[0] for s in steps])
    axis = np.diff(np.vstack([points[0], points, points[-1]]), axis=0)
    axis = axis[:-1] + axis[1:]
    right = np.stack([-axis[:, 1], axis[:, 0]], axis=1) / np.linalg.norm(axis, axis=1)[:, None]
    shifts = np.interp(steps, nodes, way.get('outward', np.zeros(len(src))))
    return nodes, steps, points + right * shifts[:, None], right


def strip(a, b):
    return Polygon(np.vstack([a, b[::-1]])).buffer(0)


def parts(geom, kind):
    for item in get_parts(geom):
        if item.geom_type == kind and not item.is_empty:
            yield item
        elif item.geom_type == 'GeometryCollection':
            yield from parts(item, kind)


def tile_records():
    """Earlier MVT records have no IDs. Clip only exact matches in the surface layer."""
    survey = json.loads((ROOT / 'src/island-road-survey.json').read_text())
    edits = {i: parts for i, _, parts in survey['tileChanges']}
    rows = json.loads((ROOT / 'public/geo/urban-streets.json').read_text())['roads']
    for i, row in enumerate(rows):
        if row[1] & 5 or row[2]:
            continue
        for flat in edits.get(i, [row[3:]]):
            yield row[:3]+flat


def clip_legacy(pavement):
    changes = []
    for i in sorted(INDEX.query(pavement.buffer(.84))):
        path = PATHS[i]
        row = RECORDS[i]
        if row[0] >= 0 and path.intersection(pavement).length < 1:
            continue
        # A legacy tile line often runs parallel before it meets the kerb.
        # Trim its full shoulder width there instead of leaving a narrow overlap.
        gap = [.82, 1.8, 2.7, 3.85, 5.25, 6.8, 9][row[0]+1]
        remains = path.difference(pavement.buffer(gap))
        if remains.equals(path):
            continue
        keep = []
        for line in parts(remains, 'LineString'):
            if line.length <= 1.2:
                continue
            coords = np.array(line.coords)
            # Restore the perpendicular distance to the mouth. Stop as soon
            # as either corner of the actual end cap touches the kerb.
            for k, j in [(0, 1), (-1, -2)]:
                if np.linalg.norm(coords[k]-path.coords[k]) < .001:
                    continue
                delta = coords[k] - coords[j]
                u = delta / np.linalg.norm(delta)
                right = np.array([-u[1], u[0]])
                cap = np.array([coords[k]-gap*right, coords[k]+gap*right])
                lo, hi = 0, gap
                for _ in range(12):
                    mid = (lo+hi)/2
                    if strip(cap, cap+u*mid).intersects(pavement):
                        hi = mid
                    else:
                        lo = mid
                coords[k] += lo*u
            keep.append(coords.round(3).flatten().tolist())
        changes.append([row, keep])
    return changes


def access_joins(changes, surface, origin):
    """Meet an oblique kerb across the full width of a retained side street."""
    # fill() in island-crossings.js bisects each long shared edge down
    # to 8 m. Copy those grade breaks to the return, leaving the straight
    # edge at the side-street end intact.
    breaks = []
    for polygon in parts(surface, 'Polygon'):
        for boundary in [polygon.exterior, *polygon.interiors]:
            for a, b in zip(boundary.coords, list(boundary.coords)[1:]):
                count = 2 ** max(0, math.ceil(math.log2(math.dist(a, b) / 8)))
                breaks.extend(np.linspace(a, b, count+1)[1:-1])
    kerb = MultiPoint(breaks)
    joins = []
    filled = surface
    for row, keep in changes:
        if row[0] > 1:
            continue
        radius = [.8, 1.8, 2.7][row[0]+1]
        source = np.asarray(row[3:]).reshape(-1, 2)
        for flat in keep:
            line = np.asarray(flat).reshape(-1, 2)
            for k, j in [(0, 1), (-1, -2)]:
                end = line[k]
                if np.linalg.norm(end-source[k]) < .001:
                    continue
                axis = end-line[j]
                axis /= np.linalg.norm(axis)
                side = radius*np.array([-axis[1], axis[0]])
                cap = np.array([end-side, end+side])
                far = cap+5*axis
                # A tangent path is not a crossing. Both sides must hit
                # pavement before extending even a short section.
                if not surface.covers(LineString(far)):
                    continue
                patch = strip(cap, far).difference(filled)
                for piece in parts(patch, 'Polygon'):
                    if piece.area < .005 or piece.distance(LineString(cap)) > .002:
                        continue
                    assert not piece.interiors and piece.disjoint(LineString(far))
                    rim = snap(piece, kerb, .0001)
                    ring = np.asarray(rim.exterior.coords[:-1])-origin
                    joins.append([row[0], k, end.tolist(), ring.round(4).tolist()])
                filled = filled.union(patch)
    return joins


RECORDS = list(tile_records())
PATHS = [LineString(np.array(row[3:]).reshape(-1, 2)) for row in RECORDS]
INDEX = STRtree(PATHS)


def crossing_site(spec):
    origin = np.array(spec['center'])
    road_ids = set(spec.get('internal', []))
    for arm in spec['arms']:
        road_ids.update(arm[3:5])
    road_ids.update(row[0] for row in spec['slips'])
    cuts, axes, strips, joints, endcaps = [], {}, [], set(), []
    outside, caps = [], []
    for wid in sorted(road_ids):
        way = WAYS[wid]
        nodes, steps, points, right = sections(way)
        dist = np.linalg.norm(points-origin, axis=1)
        ix = np.flatnonzero(dist <= spec['radius'])
        assert len(ix) and len(ix) == ix[-1]-ix[0]+1, (spec['name'], wid)
        # Keep a sample at each outer end, shared with the untouched strip.
        a, b = int(ix[0]), int(ix[-1])
        if a == b:
            a, b = max(0, a-1), min(len(steps)-1, b+1)
        assert a < b
        cuts.append([wid, round(steps[a], 4), round(steps[b], 4)])
        joints.update(n for i, n in way['joins'] if steps[a] < nodes[i]+.001 and nodes[i] < steps[b]+.001)
        center, normal = points[a:b+1], right[a:b+1]
        axes[wid] = LineString(center)
        r = way['width']/2
        left, edge = center-r*normal, center+r*normal
        strips.append(strip(left, edge))
        # Allow only the new side of each shared cap to be triangulated.
        # Different slip ways can still overlap one another at their ends.
        for j in [a-1, b]:
            if 0 <= j < len(steps)-1:
                cross = points[j:j+2]
                offset = r*right[j:j+2]
                outside.append(strip(cross-offset, cross+offset))
        for i in [0, -1]:
            if (i == 0 and a) or (i == -1 and b < len(steps)-1):
                endcaps.append(LineString([left[i], edge[i]]))
                # Extend a sliver past the seam before subtracting the old strip.
                # This keeps endpoint rounding out of the wheel tracks.
                step = (center[i]-center[1 if i == 0 else -2])
                lip = .18*step/np.linalg.norm(step)
                caps.append(Polygon([left[i]-lip, edge[i]-lip, edge[i]+lip, left[i]+lip]))

    for width, *line in spec.get('aprons', []):
        strips.append(LineString(np.array(line)+origin).buffer(width/2, cap_style='flat'))
    crossings, stops, lane_lines, refuges = [], [], [], []
    apron = []
    at = lambda p: np.array(p.coords[0])

    for index, (x, z, width, inbound, outbound, *pocket) in enumerate(spec['arms']):
        point = Point(origin + [x, z])
        extra = 3.15 * sum(pocket)
        sides = []
        for entering, wid in [(True, inbound), (False, outbound)]:
            way, axis = WAYS[wid], axes[wid]
            count = way['lanes'][0]
            assert not way['lanes'][1]
            # Both axes point outwards here. Their outside kerbs have opposite signs.
            sign = -1 if entering else 1
            s = axis.project(point)
            end = 0 if entering else axis.length
            span = abs(end-s)
            assert span >= width/2+5, (spec['name'], wid, s, end, span)
            tangent = at(axis.interpolate(s+1))-at(axis.interpolate(max(0, s-1)))
            tangent *= sign / np.linalg.norm(tangent)
            normal = sign*np.array([-tangent[1], tangent[0]])
            mid = at(axis.interpolate(s))
            radius = way['width']/2
            widen = extra if entering else 0
            edge = mid + normal*(radius+widen)
            border = substring(axis, s+sign*min(span-.2, width/2+2.2), end)
            inner = border.simplify(.005).offset_curve(-sign*radius)
            sides.append((edge, inner))
            # The mouths and crossing are continuous across both carriageways.
            apron.append((edge, tangent))
            start = width/2 + 1.65
            if entering and width:
                bar = mid + tangent * start
                stops.append([bar-normal*(radius-.32), bar+normal*(radius+widen-.32)])
            pitch = (way['width']-1)/count
            if widen:
                full = min(16, span*.49)
                tail = min(span-.1, full+22)
                path = np.array([at(axis.interpolate(s+sign*d)) for d in [0, full, tail]])
                strips.append(strip(path, path+np.outer([radius+widen, radius+widen, radius-.35], normal)))
                for lane in range(sum(pocket)):
                    line = path[:2]+(radius-.5 + 3.15*lane)*normal
                    line[0] += tangent*start
                    lane_lines.append((LineString(line), 'solid'))
            # Preserve the lane pitch of moving traffic. Short approach pockets
            # branch off to the outside and never move the through lane centres.
            for k in range(1, count):
                run = substring(axis, s+sign*start, end)
                offset = run.simplify(.005).offset_curve(sign*(k-count/2)*pitch)
                assert offset.geom_type == "LineString", (wid, count, run,offset)
                change = min(offset.length, 20) if entering else 0
                if change > 0:
                    lane_lines.append((substring(offset, 0, change), 'solid'))
                if change < offset.length:
                    lane_lines.append((substring(offset, change, offset.length), 'dash'))
        (a, u), (b, v) = sides
        if width:
            crossings.append((a, b, width))
        refuge = strip(np.array(u.coords), np.array(v.coords))
        refuges.append((refuge, index in spec.get('planted', [])))
        # A dropped kerb through the median gives pedestrians a continuous path.
        # Fill skewed noses as well as the narrow gap between the stop line and zebra.
        spine = (a-b)/np.linalg.norm(a-b)
        outer = np.array([-spine[1], spine[0]])
        if np.dot(outer, (a+b)/2-origin) < 0:
            outer = -outer
        strips.append(strip(np.array([a, b]), np.array([a, b])+outer*(width/2+1.3)))

    # No extra arm behind a T. The real through carriageways define its back edge.
    boundary = []
    for i in range(1, len(apron), 2):
        a, heading = apron[i]
        b, next_heading = apron[(i+1) % len(apron)]
        reach = min(16, .37*np.linalg.norm(a-b))
        for t in np.linspace(0, 1, 8):
            boundary.append((1-t)*a+t*b - 3*t*(1-t)*reach*((1-t)*heading+t*next_heading))
    strips.append(Polygon(boundary).buffer(0))
    for wid, *mark in spec['slips']:
        if not mark:
            continue
        x, z, width = mark
        axis = axes[wid]
        s = axis.project(Point(origin+[x, z]))
        mid = at(axis.interpolate(s))
        tangent = at(axis.interpolate(s+1))-at(axis.interpolate(max(0, s-1)))
        right = np.array([-tangent[1], tangent[0]]) / np.linalg.norm(tangent)
        radius = WAYS[wid]['width']/2
        crossings.append((mid-radius*right, mid+radius*right, width))

    # Unify coplanar roads before triangulation. A small closing radius rounds
    # inside returns without deleting the kerbed medians between parallel lanes.
    for a, b, width in crossings:
        strips.append(LineString([a, b]).buffer(width*.5+.15, cap_style='flat'))
    pavement = union_all(strips).buffer(.48, quad_segs=3).buffer(-.48, quad_segs=3)
    pavement = pavement.simplify(.055, preserve_topology=True)
    pavement = union_all([pavement, *caps]).difference(union_all(outside)).simplify(.0002)
    # Quantize *before* extracting rings. Per-coordinate rounding after
    # clipping can flip tiny edges at a shared cap and confuse triangulation.
    pavement = set_precision(pavement, .002).simplify(.004)
    decks, edges = [], []
    for polygon in parts(pavement, 'Polygon'):
        if polygon.area < .5:
            continue
        holes = []
        for ring in polygon.interiors:
            island = Polygon(ring)
            if island.area > 5:
                holes.append(ring)
                refuges.append((island, spec.get('greenIslands', False)))
        decks.append(Polygon(polygon.exterior, holes))
    surface = union_all(decks)
    changes = clip_legacy(surface)
    islands = []
    remaining = surface.buffer(.06).union(union_all(outside))
    # Keep paved landings at zebra exits, including the short right-turn
    # crossings. A wide island needs room for walking around its planting.
    approaches = []
    for a, b, depth in crossings:
        direction = (b-a)/np.linalg.norm(b-a)
        approaches.append(LineString([a-5*direction, b+5*direction]).buffer(depth/2, cap_style='flat'))
    walk = union_all(approaches)
    for patch, green in sorted(refuges, key=lambda pair: pair[0].area, reverse=True):
        for pad in parts(patch.difference(remaining), 'Polygon'):
            # Remove pointed sub-kerb tails and leave a flush path across each mouth.
            rounded = pad.buffer(-.24).buffer(.24, quad_segs=2).simplify(.09)
            for part in parts(set_precision(rounded.difference(remaining), .002), 'Polygon'):
                if part.area < 3 or part.interiors:
                    continue
                border = min(3.2, max(.74, part.area/450))
                planting = part.buffer(-border).difference(walk).simplify(.14) if green else Polygon()
                remaining = remaining.union(part.buffer(.06))
                islands.append((part, [p for p in parts(planting, 'Polygon') if p.area > 2]))
    # Do not draw the pale edge across a surviving access road. The
    # original centreline still runs into the intersection, unlike the
    # trimmed line ending at the nearest corner of its rectangular cap.
    openings = [LineString(np.array(row[3:]).reshape(-1, 2)).buffer([1.8, 2.7][row[0]])
                for row, keep in changes if keep and row[0] in (0, 1)]
    seams = union_all([union_all(endcaps).buffer(.64), *openings])
    for deck in decks:
        for inset in parts(deck.buffer(-.26, quad_segs=2), 'Polygon'):
            edges.extend(parts(inset.exterior.difference(seams).simplify(.07), 'LineString'))
    # Keep stripe ends inside the asphalt even where a slip bends sharply.
    for a, b, depth in crossings:
        paint = substring(LineString([a, b]), .22, -.22).buffer(depth*.5, cap_style='flat')
        assert paint.difference(surface).area < .001, (spec['name'], paint.difference(surface).area)
    def points(coords):
        return np.round(np.asarray(coords)-origin, 3).tolist()

    def ring(poly):
        return points(poly.coords[:-1])

    return dict(name=spec['name'], center=spec['center'], cuts=cuts, nodes=sorted(joints),
                merges=spec.get('merges', []),
                pavement=[[ring(d.exterior), *map(ring, d.interiors)] for d in decks],
                islands=[[ring(p.exterior), *[ring(plant.exterior) for plant in plants]] for p, plants in islands],
                legacy=changes, joins=access_joins(changes, surface, origin),
                edges=[points(e.coords) for e in edges if e.length > 1],
                crossings=[[points([a, b]), width] for a, b, width in crossings],
                stops=[points(p) for p in stops],
                solid=[points(p.coords) for p, k in lane_lines if k == 'solid'],
                dash=[points(p.coords) for p, k in lane_lines if k == 'dash'])


if __name__ == '__main__':
    data = [crossing_site(spec) for spec in json.loads(SURVEY.read_text())]
    for site in data:
        for outer, *holes in site['pavement']:
            assert Polygon(outer, holes).is_valid, site['name']
        for rings in site['islands']:
            assert all(Polygon(ring).is_valid for ring in rings), site['name']
    legacy = [change for site in data for change in site.pop('legacy')]
    edit_file = OUT.with_name('island-crossing-edits.json')
    edit_file.write_text(json.dumps(legacy, separators=(',', ':')) + '\n')
    OUT.write_text('[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':'))
                                      for s in data) + '\n]\n')
    print(len(data), 'intersections,', sum(len(s['crossings']) for s in data), 'crosswalks')
