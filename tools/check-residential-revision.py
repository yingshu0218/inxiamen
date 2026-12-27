# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy>=1.26"]
# ///
"""Reproduce the household mapping from two city exports without editing either.

Run check-lane-compatibility.py on the same inputs to check changed ground
coverage. The lane indices address routes. Only fronts carry household ids.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

import shapely as s

ground = runpy.run_path(str(Path(__file__).with_name('prepare-residential-grounds.py')))
root, geo, read = ground['ROOT'], ground['GEO'], ground['read']
data = root/'tools/data'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verified_frontages(config, old, new):
    # Only back or side walls in the named street-edge edits can move.
    # Match *both* ends of each ring replacement exactly, including holes.
    by_shape = {p.normalize().wkb:i for i,p in enumerate(new)}
    if len(by_shape) != len(new) or len({p.normalize().wkb for p in old}) != len(old):
        raise ValueError('Ambiguous household footprint')
    changes = {
        ground['polygon'](rings).normalize().wkb:
            [ground['polygon'](part).normalize().wkb for part in parts]
        for rings, use, parts, cause in read(root/'src/island-housing-adjustments.json')
        if use == 1 and cause in ('clear', 'street', 'commercial')
    }
    # Resolve the next set of exact, post-survey rings as well. These changes
    # keep the two original frontage segments on the revised street wall.
    retirement_sources = {}
    for file in ['island-road-reviews', 'island-site-reviews', 'island-image-reviews',
                 'island-neighbour-reviews', 'island-alley-reviews', 'island-coast-reviews']:
        for case, rings, use, parts in read(root / ('src/' + file + '.json')):
            if use != 1:
                continue
            source = ground['polygon'](rings).normalize().wkb
            images = [ground['polygon'](p).normalize().wkb for p in parts]
            # Entrance IDs refer to the first survey. Cases 177 and 697
            # already had a single, verified street trim before this review.
            if file in ('island-alley-reviews', 'island-coast-reviews') and not images:
                retirement_sources[file.split('-')[1], case] = {source} | {k for k, prior in changes.items() if prior == [source]}
            for key, prior in changes.items():
                if prior == [source]:
                    changes[key] = images
            changes[source] = images
    for i, case in ground['retired_survey_fronts']().items():
        former = old[i].normalize().wkb
        sources = retirement_sources[case]
        if changes.get(former) != [] or former not in sources or not sources.isdisjoint(by_shape):
            raise ValueError(f'Unverified survey {case} retirement of entrance {i}')
    for i, name in [(8846, 'Dongdu'), (6566, 'Guomao'), (242, 'Gaoqi Dao')]:
        retired = old[i].normalize().wkb
        if changes.get(retired) != [] or retired in by_shape:
            raise ValueError(f'Unverified {name} retirement')
    moved, images = [], []
    for i, a, b, *_ in ground['revised_fronts'](config['fronts']):
        shape = old[i].normalize().wkb
        if shape not in by_shape:
            # Only a single explicit replacement may inherit a frontage.
            shape, = changes[shape]
        j = by_shape[shape]
        if i != j:
            moved.append([i,j])
        if not new[j].boundary.buffer(.008).covers(s.LineString([a,b])):
            raise ValueError(f'Frontage {i} leaves the revised wall')
        images.append(j)
    if len(images) != len(set(images)):
        raise ValueError('Two addresses resolve to one frontage')
    return ground['footprint_digest'](new, images), moved


def revision(previous, current):
    lanes, links = data/'residential-lanes.json', data/'residential-links.json'
    source, target = sha(previous), sha(current)
    if source != read(lanes)['sourceSHA256'] or source != read(links)['sourceSHA256']:
        raise ValueError('Previous export differs from the residential survey')
    if target != read(geo/'city-blocks/manifest.json')['sourceSHA256']:
        raise ValueError('Current export differs from the installed city')
    island = ground['polygon']([read(geo/'islands.json')['xiamen']]).buffer(-3)
    old, new = (ground['footprints'](p, island)[1] for p in (previous, current))
    config = ground['residential_input'](links, 'links', source, old)
    digest, moved = verified_frontages(config, old, new)
    return dict(previous=source, current=target, lanes=sha(lanes), links=sha(links),
                footprints=digest, moved=moved)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('previous', type=Path)
    parser.add_argument('current', type=Path)
    parser.add_argument('--output', type=Path, help='Write a new file for review instead of comparing')
    args = parser.parse_args()
    result = revision(args.previous, args.current)
    if args.output:
        with args.output.open('x') as file:
            file.write(json.dumps(result, separators=(',', ':'))+'\n')
    elif result != read(data/'residential-revision.json'):
        raise SystemExit('Residential revision does not match the two exports')
    print(json.dumps(result))
