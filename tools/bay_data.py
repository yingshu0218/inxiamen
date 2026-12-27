"""Decode the flight area's OSM snapshot into the same metre frame as the scene."""
from collections import Counter
from pathlib import Path
import gzip
import hashlib
import json
import runpy
import sys
import urllib.request

import mapbox_vector_tile as mvt
import numpy as np
import shapely as sh

TOOLS = Path(__file__).resolve().parent
FRAME = runpy.run_path(str(TOOLS / 'outer-road-data.py'))
EXTENT = (-19000, -16000, 19000, 16000)
BAY = (-14600, -3400, -7160, 4600)
SOURCE = 'https://tiles.openfreemap.org/planet/20261220_080001_pt/14/{x}/{y}.pbf'


def vector_tiles(root):
    folder = root / 'pbf'
    folder.mkdir(parents=True, exist_ok=True)
    a, b = FRAME['tile'](*EXTENT[:2])
    c, d = FRAME['tile'](*EXTENT[2:])
    hashes = {}
    for x in range(a, c+1):
        for y in range(b, d+1):
            file = folder / f'{x}-{y}.pbf'
            if not file.is_file():
                req = urllib.request.Request(SOURCE.format(x=x, y=y),
                                             headers={'User-Agent':'Xiamen-Coastal-Flight offline land survey'})
                with urllib.request.urlopen(req, timeout=30) as response:
                    file.write_bytes(response.read())
            blob = file.read_bytes()
            hashes[file.name] = hashlib.sha256(blob).hexdigest()
            if blob[:2] == b'\x1f\x8b':
                blob = gzip.decompress(blob)
            yield x, y, mvt.decode(blob, default_options={'y_coord_down':True})
    if hashes != json.loads((TOOLS/'data/bay-approach/tile-sha.json').read_bytes()):
        raise ValueError('Vector snapshot differs from the reviewed tiles')
    (root / 'tile-sha.json').write_text(json.dumps(hashes, indent=2)+'\n')


def decode(root):
    counts = Counter()
    with gzip.open(root / 'vector.jsonl.gz', 'wt') as out:
        for x, y, layers in vector_tiles(root):
            geo = FRAME['geo']
            clip = sh.box(*geo(x, y, 0, 0), *geo(x, y, 4096, 4096))
            local = clip.intersects(sh.box(*BAY))
            def project(points):
                return np.array([geo(x, y, u, v) for u, v in points])
            for name in ['landuse', 'landcover', 'park', 'water', 'waterway', 'transportation', 'building']:
                if name not in layers or (not local and name == 'building'):
                    continue
                assert layers[name]['extent'] == 4096
                for obj in layers[name]['features']:
                    props = obj['properties']
                    shape = sh.geometry.shape(obj['geometry'])
                    shape = sh.transform(shape, project)
                    if not shape.is_valid:
                        shape = sh.make_valid(shape)
                    shape = shape.intersection(clip)
                    if shape.is_empty:
                        continue
                    counts[name, props.get('class')] += 1
                    print(json.dumps([name, props, obj.get('id'), shape.wkb_hex],
                                     separators=(',',':')), file=out)
    print(counts.most_common(48))


def records(root):
    with gzip.open(root / 'vector.jsonl.gz', 'rt') as f:
        for row in f:
            name, props, key, wkb = json.loads(row)
            yield name, props, key, sh.from_wkb(wkb)


if __name__ == '__main__':
    decode(Path(sys.argv[1]))
