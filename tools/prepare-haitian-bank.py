"""Update the shared island contour and the local distance field. Repack with pack-terrain.mjs."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
import shapely as s

root = Path(__file__).resolve().parents[1]
geo = root / 'public/geo'
bank = json.loads((root / 'src/coast/haitian.json').read_text())['bank']
path = geo / 'islands.json'
data = json.loads(path.read_text())
ring = data['xiamen']
ring[ring.index(bank[0]):ring.index(bank[-1])+1] = bank
assert s.LineString(bank).is_simple
path.write_text(json.dumps(data, separators=(',', ':')) + '\n')

# Evaluate a signed distance, not the distance to a rasterised binary mask.
# Limit writes to the inner basin and leave the quay at the mouth intact.
path = geo / 'coast-distance.png'
field = np.array(Image.open(path))
h, w = field.shape
bounds = json.loads((geo / 'manifest.json').read_text())
def centres(axis, count):
    lo, hi = [bounds[axis + side] for side in ('min', 'max')]
    return lo + (np.arange(count) + .5) * (hi - lo) / count

x, z = centres('x', w), centres('z', h)
col = np.flatnonzero((x > -5530) & (x < -4110))
row = np.flatnonzero((z > -3000) & (z < -1860))
points = s.points(*np.meshgrid(x[col], z[row]))
land = s.Polygon(ring).buffer(0)
s.prepare(land)
hit = s.dwithin(points, s.LineString(bank), 55)
dist = s.distance(land.boundary, points[hit]) * np.where(s.contains(land, points[hit]), 1, -1)
region = field[np.ix_(row, col)]
region[hit] = np.rint(128 + dist * .5).astype('uint8')
field[np.ix_(row, col)] = region
Image.fromarray(field).save(path, optimize=True)
print('Haitian shoreline', len(bank), 'stations,', hit.sum(), 'distance samples')
