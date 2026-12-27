"""Clip obsolete court surfaces to the two field surveys before baking near tiles.

Run from the repo root. Pass the V19 checkout and a working output directory.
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


def update(base, dest):
    manifest = read('public/geo/city-blocks/manifest.json')
    index = read(base / 'src/residential/grounds-index.json')
    sites = read(tools / 'data/coast-01-lots.json')
    fronts = read(tools / 'data/residential-links.json')['fronts']
    active = ground['revised_fronts'](fronts)
    entrances = s.union_all([ground['doorstep'](f)[1] for f in active]).buffer(.15)
    retired = {key for key, (site, _) in ground['retired_survey_fronts']().items() if site == 'coast'}
    sites = [s.Polygon(ring) for zone in sites.values() for ring in zone]
    towers = read(tools.parent / 'src/ordinary-surveys/xm-020-wutong.json')['buildings']
    sites.extend(s.Polygon(b['rings'][0]).buffer(.5) for b in towers)
    assert all(p.is_valid for p in sites)
    sites.extend(ground['doorstep'](f)[2].buffer(.16) for f in fronts if f[0] in retired)
    # The nine eastern paths and four works tracks were already traced on
    # these photos. Preserve full widths, mitres and joins across lot edges.
    villages = read(tools.parent / 'src/residential/island-villages.json')
    lanes = [s.LineString(lane['line']).buffer(lane['halfWidth'], quad_segs=3,
             join_style='mitre', mitre_limit=1.6) for village in villages
             if village['sample'] in ('huandao-east', 'huandao-clearing')
             for lane in village['lanes']]
    protected = s.union_all(lanes).buffer(.1).union(entrances)
    surface = s.union_all(sites).difference(protected)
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
    update(*(Path(p) for p in sys.argv[1:]))
