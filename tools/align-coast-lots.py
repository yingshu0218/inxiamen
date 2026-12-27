"""Clip obsolete court surfaces to the two field surveys before baking near tiles.

Run from the repo root. Pass the V19 checkout and a working output directory.
For the subsequent island patches, pass V20 and add --lots-02 after the directory.
Like align-island-alleys, keep all confirmed entrance connections intact.
"""
import gzip
import hashlib
import json
from pathlib import Path
import runpy
import sys
import numpy as np
import shapely as s

tools = Path(__file__).resolve().parent
methods = runpy.run_path(str(tools / 'align-island-alleys.py'))
ground = methods['ground']
read = ground['read']


def update(base, dest, lots02=False):
    manifest = read('public/geo/city-blocks/manifest.json')
    index = read(base / 'src/residential/grounds-index.json')
    sites = read(tools / 'data/coast-01-lots.json')
    fronts = read(tools / 'data/residential-links.json')['fronts']
    active = ground['revised_fronts'](fronts)
    entrances = s.union_all([ground['doorstep'](f)[1] for f in active]).buffer(.15)
    villages = read(tools.parent / 'src/residential/island-villages.json')
    removed = ground['retired_survey_fronts']()
    previous = read(base / 'tools/data/residential-retired-fronts.json')
    retired = set(removed) - {row['front'] for row in previous}
    if lots02:
        # Keep the 9 traced tracks on the Qianpu worksite, clearing only
        # the solid beige pavement that masks the different soil types.
        shapes = [s.Polygon(v['clearedGround']) for v in villages if v['sample']=='qianpu-north']
        surveys = sorted((tools.parent/'src/ordinary-surveys').glob('xm-021-*.json'))
        samples = ('qianpu-north', 'qianpu-south')
        cases = {removed[key] for key in retired}
        for case,rings,_,_ in read(tools.parent/'src/island-coast-reviews.json'):
            if ('coast',case) in cases:
                shapes.append(s.Polygon(rings[0]).buffer(.5))
    else:
        shapes = [s.Polygon(ring) for zone in sites.values() for ring in zone]
        surveys = [tools.parent / 'src/ordinary-surveys/xm-020-wutong.json']
        samples = ('huandao-east','huandao-clearing')
    for path in surveys:
        doc = read(path)
        shapes.extend(s.Polygon(b['rings'][0]).buffer(.5) for b in doc['buildings'])
        if lots02:
            shapes.extend(s.Polygon(r['rings'][0]).buffer(.5) for r in doc['retire'])
    assert all(p.is_valid for p in shapes)
    shapes.extend(ground['doorstep'](f)[2].buffer(.16) for f in fronts if f[0] in retired)
    lanes = [s.LineString(lane['line']).buffer(lane['halfWidth'], quad_segs=3,
             join_style='mitre', mitre_limit=1.6) for village in villages
             if village['sample'] in samples
             for lane in village['lanes']]
    protected = s.union_all(lanes).buffer(.1).union(entrances)
    surface = s.union_all(shapes).difference(protected)
    s.prepare(surface)
    changed = {}
    dest.mkdir(parents=True, exist_ok=True)
    for tile in manifest['tiles']:
        key = tile['id']
        size = manifest['cellMeters']
        origin = np.array(tile['grid']) * size
        if key not in index or not s.dwithin(surface, s.box(*origin, *(origin + size)), 2):
            continue
        original = gzip.decompress((base / 'public/geo/residential-grounds' / index[key]).read_bytes())
        row = json.loads(original)
        methods['reserve'](row, origin, surface, surface)
        if row == json.loads(original):
            continue
        extra = ground['extra_bounds'](row, tile, size)
        raw = gzip.compress(json.dumps(row, separators=(',', ':')).encode(), compresslevel=6, mtime=0)
        file = key+'-'+hashlib.sha256(raw).hexdigest()[:12]+'.json.gz'
        (dest / file).write_bytes(raw)
        changed[key] = [file, extra]
    (dest.parent / 'grounds.json').write_text(json.dumps(changed) + '\n')
    print(changed)


if __name__ == '__main__':
    update(Path(sys.argv[1]), Path(sys.argv[2]), '--lots-02' in sys.argv[3:])
