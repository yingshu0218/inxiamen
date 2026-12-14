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

ground = runpy.run_path(str(Path(__file__).with_name('prepare-residential-grounds.py')))
root, geo, read = ground['ROOT'], ground['GEO'], ground['read']
data = root/'tools/data'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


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
    ids = [row[0] for row in config['fronts']]
    by_shape = {p.normalize().wkb:i for i,p in enumerate(new)}
    if len(by_shape) != len(new) or len({p.normalize().wkb for p in old}) != len(old):
        raise ValueError('Ambiguous household footprint')
    mapped = [by_shape[old[i].normalize().wkb] for i in ids]
    digest = ground['footprint_digest'](old, ids)
    if digest != ground['footprint_digest'](new, mapped):
        raise ValueError('Changed household footprint')
    return dict(previous=source, current=target, lanes=sha(lanes), links=sha(links),
                footprints=digest, moved=[[i,j] for i,j in zip(ids,mapped) if i != j])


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
