"""Check surveyed passages using the actual road packets and rendered faces."""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
import shapely as sh

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
alleys = runpy.run_path(str(TOOLS/'audit-island-alleys.py'))
read = alleys['read']
district = (-1290, 3880, -215, 4940)


def local_faces(faces):
    xmin, zmin, xmax, zmax = district
    mask = ((faces[:, :, 0].min(1) < xmax) & (faces[:, :, 0].max(1) > xmin)
            & (faces[:, :, 2].min(1) < zmax) & (faces[:, :, 2].max(1) > zmin))
    area = sh.polygons(faces[mask][:, :, [0, 2]])
    return area[sh.area(area) > 1e-8]


def audit(streamed):
    root = alleys['geo']/'street-stream'
    records = []
    for tile in read(root/'manifest.json')['tiles']:
        data = gzip.decompress((root/tile['file']).read_bytes())
        assert hashlib.sha256(data).hexdigest()[:12] in tile['file']
        records.extend(json.loads(data))
    paths = read(ROOT/'src/south-hillside-lanes.json')
    assert len(paths) == 25 and all(records.count(row) == 1 for row in paths)
    assert Counter(r[0] for r in paths) == {-1: 22, 0: 3}
    lines = np.array([sh.LineString(np.reshape(r[3:], (-1, 2))) for r in paths])
    assert sh.is_simple(lines).all() and sh.within(lines, sh.box(*district)).all()
    # A short join into an existing surface is expected. Catch a walking
    # path laid along the centre or the side of an existing local driveway.
    for row in records:
        if row[0] != 1 or row[1:3] != [0, 0]:
            continue
        drive = sh.LineString(np.reshape(row[3:], (-1, 2)))
        if not drive.intersects(sh.box(*district)):
            continue
        # A 5.4 m access road may have a separate footway at its kerb.
        # Measure just the centreline inside the actual carriageway.
        coincident = sh.length(sh.intersection(lines, drive.buffer(5.4 / 2)))
        assert (coincident < 14).all(), (row, coincident.max())
    main = [local_faces(alleys['clearance']['street_faces'](k))
            for k in ['drive', 'service', 'shoulder']]
    base = sh.union_all(np.concatenate(main))
    overlap = sh.length(sh.intersection(lines, base))
    assert (overlap < 20).all(), overlap
    for level in ['near', 'mid']:
        pavement = sh.union_all(local_faces(streamed[level])).buffer(.005)
        paths_here = lines if level == 'near' else lines[[r[0] >= 0 for r in paths]]
        missing = sh.length(sh.difference(paths_here, pavement))
        assert (missing < .001).all(), (level, missing)
        if level == 'near':
            network = sh.get_parts(pavement.union(base.buffer(.005)))
            assert any(sh.covers(component, lines).all() for component in network)
        print(level, len(paths_here), 'continuous paths', round(sh.length(paths_here).sum(), 2), 'm')


if __name__ == '__main__':
    audit(alleys['street_mesh'](ROOT))
