# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Check the shipped footprints, collision polygons and paved alleys together."""
from collections import Counter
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


def check_paving(cell, footprint, corridor, axis, streets):
    name = read(SRC/'grounds-index.json')[cell]
    ident, layers, trees, edges = read(GEO/'residential-grounds'/name)
    assert ident == cell
    origin = np.array(list(map(int, cell.split('_')))) * 1080

    def world(points):
        return np.reshape(points, (-1, 2)) * .02 + origin

    occupied = footprint.union(corridor)
    assert not s.intersects(s.points(world(trees)), occupied).any()
    assert not s.intersects(s.linestrings(world(edges).reshape(-1, 2, 2)), occupied).any()
    paved = []
    for layer, (xy, indices) in enumerate(layers):
        mesh = s.polygons(world(xy)[np.reshape(indices, (-1, 3))])
        local = mesh[s.intersects(mesh, occupied.envelope)]
        # Newly laid surfaces are trimmed to the walls before grid rounding.
        assert s.area(s.intersection(local, footprint)).sum() < .001, layer
        if layer in (4, 6):  # street entry and pedestrian paving
            paved.extend(local)
    # At a street entrance the existing road mesh takes over from the paving.
    surface = s.union_all(paved).union(streets)
    missing = axis.difference(surface.buffer(.03))
    assert missing.is_empty, (cell, missing.length, missing.bounds)
    coverage = corridor.intersection(surface).area / corridor.area
    assert coverage > .99, coverage
    return coverage


def street_surface(bounds):
    ground = runpy.run_path(str(ROOT/'tools/prepare-residential-grounds.py'))
    roads, walks = ground['street_index']()
    return s.union_all([*ground['clipped'](roads, bounds),
                        *(p for p in walks if p.intersects(bounds))])


def check(name):
    source = read(SRC/(name + '.json'))
    bounds = s.box(*source['reviewBounds'])
    streets = s.Polygon()
    if name == 'xiaodongshan':
        sample = next(row for row in read(SRC/'island-profile-sources.json') if row['id'] == source['sample'])
        assert sample['imageryOriginalDate'] == source['imageryOriginalDate']
        lanes = sample['lanes'] + source['additionalLanes']
        expected = {1: 99}
    else:
        assert name == 'andou' and source['imageryOriginalDate'] == '2025-02-11'
        lanes = source['lanes']
        assert len(lanes) == 78 and len(source['corrections']) == 26
        streets = street_surface(bounds)
        expected = {1: 391, 2: 110}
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
        for rings, tone in zip(correction['replacement'], correction['roofTones'], strict=True):
            p = shape(rings)
            assert p.is_valid and p.area > 35 and key(p) not in homes
            homes[key(p)] = p, tone, correction.get('use', 1)
    assert Counter(row[2] for row in homes.values()) == expected
    footprint = s.union_all([row[0] for row in homes.values()])
    assert len(footprint.geoms) == len(homes)
    assert not footprint.intersects(corridor) and not footprint.intersects(streets)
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
                assert not p.intersects(clear), (level, p.bounds)
                if ident in homes:
                    seen[ident] += 1
                    if level != 'collision':
                        assert (body['roofTone'], body['use']) == homes[ident][1:]
                    if level == 'near':
                        assert body['verifiedLaneTrim'] and body['correctedResidentialFootprint']
                elif not body.get('base'):
                    assert not p.intersects(footprint), (level, p.bounds)
        assert seen == Counter(homes.keys()), level
    coverage = check_paving(source['cell'], footprint, corridor, axis, streets)
    print(json.dumps(dict(sample=name, revision=manifest['revision'], originalInputs=len(originals),
          buildings=len(homes), laneTraces=len(lanes), lengthM=round(axis.length, 1),
          pavedPercent=round(100*coverage, 2)), indent=2))


if __name__ == '__main__':
    check('xiaodongshan')
    check('andou')
