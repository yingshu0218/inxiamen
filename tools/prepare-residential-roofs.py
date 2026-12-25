"""Bake a single-channel roof distance field from the shipped city outlines.

Run after preparing city blocks and the skyline. No imagery, new footprints or
changes to collision data. Units before the atlas transform are metres.
"""
from collections import Counter
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import struct

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
SIZE = 4096
SCALE = .80
PAD = 1.0


def packet(tile, level):
    with gzip.open(PUBLIC / tile[level]['url'].lstrip('/')) as stream:
        data = json.load(stream)
    assert data['id'] == tile['id'] and data['level'] == level
    return data['records']


def eligible(b, island):
    if any(b.get(k) for k in ('base', 'lot', 'surveyedVolume', 'neicuoaoRoof', 'roof', 'streetFrontage')):
        return False
    if not (b.get('use') == 1 or (not b.get('use') and b.get('residentialFinish') and b['height'] < 72)):
        return False
    return b['height'] >= 5 and sh.contains_xy(island, b['x'], b['z'])


def panels(poly):
    """Choose short, interior joins at recesses, with substantial decks on both sides."""
    if (poly.area < 180 or len(poly.exterior.coords) > 125 or
            poly.area > .9 * poly.convex_hull.area):
        return [poly]
    ring = np.array(sh.remove_repeated_points(poly).exterior.coords[:-1])
    if not poly.exterior.is_ccw:
        ring = ring[::-1]
    n = len(ring)
    edges = np.roll(ring, -1, axis=0) - ring
    lengths = np.linalg.norm(edges, axis=1)
    direction = edges / lengths[:, None]
    prev = np.roll(direction, 1, axis=0)
    cross = prev[:, 0]*direction[:, 1] - prev[:, 1]*direction[:, 0]
    corners = np.flatnonzero(cross < -.4)
    candidates = []
    for a in corners:
        # Join two facing inlets, or continue an existing wall across a bend.
        for b in corners:
            if b > a+1 and b-a < n-1:
                candidates.append((math.dist(ring[a], ring[b]), a, b, ring[b]))
        for ray in [prev[a], -direction[a]]:
            hit = poly.exterior.intersection(sh.LineString([ring[a], ring[a]+ray*15]))
            for point in sh.get_coordinates(hit):
                distance = math.dist(ring[a], point)
                if distance < 1:
                    continue
                # End the stroke exactly on the opposite side of the ring.
                t = np.clip(np.sum((point-ring)*direction,axis=1),0,lengths)
                b = np.argmin(np.sum((ring+t[:,None]*direction-point)**2,axis=1))
                if b not in (a, (a-1)%n):
                    candidates.append((distance*1.35, a, (b+1)%n, point))
    hull = poly.convex_hull.area
    for cost, a, b, endpoint in sorted(candidates, key=lambda row:row[0]):
        if cost > 20:
            break
        d = endpoint-ring[a]
        if cost < .65 or not poly.contains(sh.LineString([ring[a]+d*.001, endpoint-d*.001])):
            continue
        ordered = np.roll(ring, -a, axis=0)
        j = (b-a)%n
        if j < 2 or (j >= n-1 and math.dist(endpoint, ordered[-1]) < .1):
            continue
        left = ordered[:j].tolist() + [endpoint]
        right = [ordered[0], endpoint] + ordered[j:].tolist()
        pair = [sh.remove_repeated_points(sh.Polygon(loop), .05) for loop in (left, right)]
        if any(not g.is_valid or g.area < 78 or g.area < .8*cost**2 for g in pair):
            continue
        if hull - sum(g.convex_hull.area for g in pair) < max(18, cost*2):
            continue
        if poly.interiors:
            # A join must miss every courtyard. Carry each void forward to
            # exactly one child so that its own coping is retained.
            pair = [sh.Polygon(g.exterior, [h for h in poly.interiors if g.contains(h)]) for g in pair]
            if sum(len(g.interiors) for g in pair) != len(poly.interiors):
                continue
        return [part for g in pair for part in panels(g)]
    return [poly]


def signed_distance(poly, pixels, coords):
    dist = sh.distance(pixels, poly.boundary)
    inside = sh.contains_xy(poly, coords[:, :, 0], coords[:, :, 1])
    dist[~inside] *= -1
    return dist


def relief(poly, pixels, coords):
    # Alternating signs keep a crisp joint through bilinear interpolation.
    # Use the nearest panel even outside the silhouette, to pad atlas edges.
    parts = sorted(panels(poly), key=lambda g: -g.area)
    if len(parts) == 1:
        return signed_distance(poly, pixels, coords), 0
    signs = []
    nearest = np.full(pixels.shape, -np.inf)
    result = np.zeros(pixels.shape)
    for i, part in enumerate(parts):
        weights = [part.boundary.intersection(g.boundary).length for g in parts[:i]]
        sign = -signs[np.argmax(weights)] if weights and max(weights)>.05 else 1
        signs.append(sign)
        dist = signed_distance(part, pixels, coords)
        mask = dist > nearest
        result[mask] = sign * dist[mask]
        nearest[mask] = dist[mask]
    return result, len(parts)


def rectangle(poly, x, z):
    corners = np.array(poly.minimum_rotated_rectangle.exterior.coords)
    axes = np.diff(corners[:3], axis=0)
    axis = axes[np.argmax(np.sum(axes**2, axis=1))]
    c, s = np.round(axis / np.linalg.norm(axis), 6)
    if c < 0:
        c, s = -c, -s
    basis = np.array([[c, s], [-s, c]])
    points = (np.array(poly.exterior.coords) - [x, z]) @ basis.T * SCALE
    origin = np.round(PAD - points.min(axis=0), 3)
    width, height = np.ceil(points.max(axis=0) + origin + PAD).astype(int)
    return width, height, basis, origin


def field(poly, x, z, width, height, basis, origin):
    j, i = np.mgrid[0:height, 0:width]
    local = (np.stack([i, j], axis=2) + .5 - origin) / SCALE
    coords = local @ basis + [x, z]
    pixels = sh.points(coords)
    signed, parts = relief(poly, pixels, coords)
    return np.rint(np.clip(20 + signed * 5, 0, 40)).astype(np.uint8), parts


def bake():
    manifest = json.loads((PUBLIC / 'geo/city-blocks/manifest.json').read_text())
    island = sh.Polygon(json.loads((PUBLIC / 'geo/islands.json').read_text())['xiamen'])
    sh.prepare(island)
    tiles, jobs = {}, []
    stats = Counter()
    for tile in manifest['tiles']:
        near = packet(tile, 'near')
        far = packet(tile, 'far')
        mid = packet(tile, 'mid')
        records = []
        keys = [(math.floor(b['x']*2+.5), math.floor(b['z']*2+.5)) for b in near]
        # The mid-tier writer rounds centres to six decimals. A half-grid
        # tie can move to the neighbouring appearance seed after rounding.
        mid_keys = [(math.floor(b['x']*2+.5), math.floor(b['z']*2+.5)) for b in mid]
        counts, mid_counts = Counter(keys), Counter(mid_keys)
        for b, distant, key, mid_key in zip(near, far, keys, mid_keys, strict=True):
            corners = sum(map(len, distant['rings']))
            # Even an untouched body contributes to the skyline vertex offset.
            if not eligible(b, island) or counts[key] != 1 or mid_counts[mid_key] != 1:
                records.append(corners)
                continue
            poly = sh.Polygon(b['rings'][0], b['rings'][1:])
            if not poly.is_valid or poly.area < 22 or (not b.get('use') and poly.area >= 1100):
                records.append(corners)
                continue
            x, z = np.array(key) * .5
            width, height, basis, origin = rectangle(poly, x, z)
            row = [corners, *key, *basis[0]]
            records.append(row)
            jobs.append((width, height, row, poly, x, z, basis, origin, mid_key if mid_key != key else ()))
        tiles[tile['id']] = records

    atlas = np.zeros((SIZE, SIZE), dtype=np.uint8)
    left = top = row_height = 0
    for width, height, record, *args in sorted(jobs, key=lambda job: (-job[1], -job[0])):
        if left + width > SIZE:
            top += row_height
            left = row_height = 0
        row_height = max(row_height, height)
        if top + height > SIZE:
            raise ValueError(f'Roof atlas overflow at roof {stats["homes"]}/{len(jobs)}')
        poly, x, z, basis, origin, mid_key = args
        record.extend(np.round(origin + [left, top], 3))
        record.extend(mid_key)
        data, parts = field(poly, x, z, width, height, basis, origin)
        atlas[top:top+height, left:left+width] = data
        stats['homes'] += 1
        stats['articulated'] += bool(parts)
        stats['wings'] += parts
        left += width
    height = int(top + row_height)
    header = json.dumps(dict(version=1, revision=manifest['revision'], width=SIZE, height=height, scale=SCALE,
                             tiles=tiles), separators=(',', ':')).encode()
    raw = struct.pack('<I', len(header)) + header + atlas[:height].tobytes()
    blob = gzip.compress(raw, compresslevel=6, mtime=0)
    name = 'roof-relief-' + sha256(blob).hexdigest()[:12] + '.gz'
    (PUBLIC / 'scenery' / name).write_bytes(blob)
    (ROOT / 'src/residential/roof-relief.json').write_text(json.dumps({
        'revision': manifest['revision'], 'width': SIZE, 'height': height, 'url': '/scenery/' + name,
    }) + '\n')
    print(dict(stats, atlasHeight=height, raw=len(raw), bytes=len(blob)))


if __name__ == '__main__':
    bake()
