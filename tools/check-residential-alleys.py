# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Check the shipped footprints, collision polygons and paved alleys together."""
from collections import Counter
from functools import cache
import gzip
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as s

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT/'public/geo'
SRC = ROOT/'src/residential'


def read(path):
    if path.suffix == '.gz':
        return json.loads(gzip.decompress(path.read_bytes()))
    return json.loads(path.read_bytes())


def shape(rings):
    return s.Polygon(rings[0], rings[1:])


def key(p):
    return p.normalize().wkb


def cell_paving(cell, footprint, corridor):
    name = read(SRC/'grounds-index.json')[cell]
    ident, layers, trees, edges = read(GEO/'residential-grounds'/name)
    assert ident == cell
    origin = np.array(list(map(int, cell.split('_')))) * 1080

    def world(points):
        return np.reshape(points, (-1, 2)) * .02 + origin

    occupied = footprint.union(corridor)
    assert not s.intersects(s.points(world(trees)), occupied).any()
    # grounds.js draws a 27 cm stone rim. Test the whole recorded length,
    # including the short end setbacks, so a corner cannot clip an alley.
    runs = s.linestrings(world(edges).reshape(-1, 2, 2))
    assert not s.dwithin(runs, occupied, .135).any(), cell
    paved = []
    for layer, (xy, indices) in enumerate(layers):
        if not indices:
            assert not xy, (cell, layer)
            continue
        mesh = s.polygons(world(xy)[np.reshape(indices, (-1, 3))])
        local = mesh[s.intersects(mesh, occupied.envelope)]
        # Newly laid surfaces are trimmed to the walls before grid rounding.
        assert s.area(s.intersection(local, footprint)).sum() < .001, layer
        if layer in (4, 6):  # street entry and pedestrian paving
            paved.extend(local)
    return s.union_all(paved), s.points(world(trees))


def check_paving(source, footprint, corridor, axis, streets):
    # Test the whole axis against the union, including crossings of tile seams.
    cells = source.get('groundCells', [source['cell']])
    # Each part of a crossing must be supplied by the cell visible there.
    boxes = []
    for key in cells:
        x, z = (int(value) * 1080 for value in key.split('_'))
        boxes.append(s.box(x, z, x + 1080, z + 1080))
    assert len(set(cells)) == len(cells) and s.union_all(boxes).covers(corridor), cells
    paved, trees = zip(*(cell_paving(cell, footprint, corridor) for cell in cells))
    for i, points in enumerate(trees):
        for other in trees[:i]:
            a, b = s.STRtree(points).query(other, predicate='dwithin', distance=4.25)
            assert (s.distance(other[a], points[b]) >= 4.25).all(), cells
    if len(cells) > 1:
        for cell, box, local in zip(cells, boxes, paved, strict=True):
            section = axis.intersection(box)
            assert section.length > 0, cell
            gap = section.difference(streets.union(local).buffer(.03))
            assert gap.is_empty, (cell, gap.length, gap.bounds)
    surface = s.union_all([streets, *paved])
    missing = axis.difference(surface.buffer(.03))
    assert missing.is_empty, (cells, missing.length, missing.bounds)
    coverage = corridor.intersection(surface).area / corridor.area
    assert coverage > .99, coverage
    return coverage


@cache
def inland_water():
    # Match the inland-water rings used to exclude paving at pond edges.
    polygons = []
    for water in read(GEO/'inland-water.json')['water']:
        exterior, *holes = [np.reshape(r, (-1, 2)) for r in water['rings']]
        polygons.append(s.Polygon(exterior, holes).buffer(0))
    return s.STRtree(polygons)


@cache
def street_index():
    ground = runpy.run_path(str(ROOT/'tools/prepare-residential-grounds.py'))
    roads, walks = ground['street_index']()
    return roads, s.STRtree(walks), ground['clipped']


def street_surface(bounds):
    roads, walks, clip = street_index()
    return s.union_all([*clip(roads, bounds), *clip(walks, bounds)])


# Source date, input contours, lane traces and shipped counts by land use.
REVIEWED = {
    'andou': ('2025-02-11', 26, 78, {1: 391, 2: 110}),
    'zengcuoan': ('2025-08-06', 11, 41, {1: 157}),
    'xinglong-west': ('2025-03-20', 2, 15, {1: 80}),
    'weili': ('2025-02-11', 5, 27, {1: 59, 2: 29}),
    'jinhu': ('2025-01-19', 14, 34, {1: 187}),
    'jiahe-west': ('2025-03-20', 14, 81, {1: 134, 3: 43}),
    'fanghu-north': ('2025-02-11', 6, 39, {1: 96}),
    'gaoqi-north': ('2025-03-20', 5, 19, {1: 51}),
    'huandao-east': ('2025-01-19', 9, 9, {1: 2}),
    'xianyue-south': ('2025-08-06', 5, 24, {1: 30, 3: 31}),
    'yunding-west': ('2025-08-06', 6, 27, {1: 78}),
    'gaoqi-northwest': ('2025-03-20', 7, 32, {1: 75}),
    'shapowei-north': ('2025-03-20', 8, 55, {1: 99, 5: 39}),
    'fangzhong-south': ('2025-02-11', 1, 12, {1: 22}),
    'jinshang-northwest': ('2025-02-11', 16, 47, {1: 136}),
    'jinshang-northeast': ('2025-02-11', 3, 19, {1: 28}),
    'dongdu-east': ('2025-03-20', 6, 24, {0: 29, 1: 38}),
    'lvling-north': ('2025-08-06', 8, 37, {1: 17, 2: 15, 3: 57}),
    'gaoqi-pond': ('2025-03-20', 8, 30, {1: 77}),
    'lianqian-south': ('2025-08-06', 6, 24, {1: 21, 3: 7}),
    'fanghu-west': ('2025-02-11', 9, 76, {1: 25, 2: 20, 3: 162}),
    'andou-west': ('2025-02-11', 11, 35, {1: 62, 2: 19}),
    'gaoqi-rail-west': ('2025-03-20', 6, 29, {1: 52}),
    'xianyue-yunding': ('2025-08-06', 9, 39, {1: 41, 2: 41}),
    'huli-north': ('2025-03-20', 17, 30, {0: 5, 1: 62, 2: 19, 3: 19}),
    'shapowei-west': ('2025-03-20', 14, 24, {1: 22, 5: 76}),
    'jinshang-east-rows': ('2025-08-06', 2, 12, {1: 10}),
}


def check(source):
    name = source['sample']
    bounds = s.box(*source['reviewBounds'])
    streets = s.Polygon()
    if name == 'xiaodongshan':
        sample = next(row for row in read(SRC/'island-profile-sources.json') if row['id'] == source['sample'])
        assert sample['imageryOriginalDate'] == source['imageryOriginalDate']
        lanes = sample['lanes'] + source['additionalLanes']
        expected = {1: 99}
    else:
        date, inputs, traces, expected = REVIEWED[name]
        assert source['imageryOriginalDate'] == date
        if name == 'jinhu':
            assert source['additionalImagery'][0]['imageryOriginalDate'] == '2025-08-06'
        lanes = source['lanes']
        assert len(lanes) == traces and len(source['corrections']) == inputs
        streets = street_surface(bounds)
    axis = s.union_all([s.LineString(row['line']) for row in lanes])
    corridor = s.union_all([s.LineString(r['line']).buffer(r['halfWidth'], quad_segs=3,
                           join_style='mitre', mitre_limit=1.6) for r in lanes])
    assert corridor.is_valid
    if name == 'xiaodongshan':
        gate = s.LineString(source['replacesInferredDrives']['gate'])
        assert corridor.geom_type == 'Polygon' and corridor.intersects(gate)
        # The outer few centimetres of two turns are clipped to neighbouring walls.
        clear = corridor.buffer(-.1).union(gate.buffer(.5))
    else:
        assert all(group.intersects(streets) for group in s.get_parts(corridor))
        clear = corridor
    homes = {}
    originals = set()
    for correction in source['corrections']:
        raw = key(shape(correction['rings']))
        assert raw not in originals
        originals.add(raw)
        if correction.get('retire'):
            assert 'replacement' not in correction and 'roofTones' not in correction
            continue
        for rings, tone in zip(correction['replacement'], correction['roofTones'], strict=True):
            p = shape(rings)
            assert p.is_valid and p.area > 35 and key(p) not in homes
            homes[key(p)] = p, tone, correction.get('use', 1)
    retired = sum(bool(c.get('retire')) for c in source['corrections'])
    assert retired == (7 if name == 'huandao-east' else 0)
    assert Counter(row[2] for row in homes.values()) == expected
    footprint = s.union_all([row[0] for row in homes.values()])
    assert len(footprint.geoms) == len(homes)
    assert not footprint.intersects(corridor) and not footprint.intersects(streets)
    # A rooftop can project over the bank. Verify the corrected walls and
    # full alley widths against the same 1.5 m margin as the ground export.
    for feature in (footprint, corridor):
        hits = inland_water().query(feature, predicate='dwithin', distance=1.5)
        assert not len(hits), (name, 'inland water clearance', hits)
    manifest = read(GEO/'city-blocks/manifest.json')
    assert bounds.covers(footprint.union(corridor))
    nearby = [t for t in manifest['tiles'] if bounds.intersects(s.box(*t['bounds']))]
    for level in ('near', 'mid', 'far', 'collision'):
        seen = Counter()
        for tile in nearby:
            packet = read(ROOT/('public' + tile[level]['url']))
            for body in packet['records']:
                p = shape(body['rings'])
                if not p.intersects(bounds):
                    continue
                ident = key(p)
                assert ident not in originals
                assert not p.intersects(clear), (name, level, p.bounds)
                if ident in homes:
                    seen[ident] += 1
                    if level != 'collision':
                        assert (body['roofTone'], body['use']) == homes[ident][1:]
                    if level == 'near':
                        assert body['verifiedLaneTrim'] and body['correctedResidentialFootprint']
                elif not body.get('base'):
                    assert not p.intersects(footprint), (name, level, p.bounds)
        assert seen == Counter(homes.keys()), level
    coverage = check_paving(source, footprint, corridor, axis, streets)
    print(json.dumps(dict(sample=name, revision=manifest['revision'], originalInputs=len(originals),
          buildings=len(homes), laneTraces=len(lanes), lengthM=round(axis.length, 1),
          pavedPercent=round(100*coverage, 2)), indent=2))


if __name__ == '__main__':
    check(read(SRC/'xiaodongshan.json'))
    villages = [read(SRC/'andou.json'), *read(SRC/'island-villages.json')]
    assert Counter(v['sample'] for v in villages) == Counter(REVIEWED.keys())
    for village in villages:
        check(village)
