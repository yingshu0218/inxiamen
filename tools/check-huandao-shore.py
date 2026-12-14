"""Rebuild the coast beach mask in memory and sample the production distance texture."""
from pathlib import Path
import importlib.util
import json
import math
from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('prepare_island_beaches', root / 'tools/prepare-island-beaches.py')
generator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(generator)
config, outlines = generator.load_inputs()
north = json.loads((root / 'src/coast/north.json').read_text())
survey = json.loads((root / 'src/coast/survey.json').read_text())
mask = Image.open(root / 'public/scenery/huandao-beaches.png').convert('RGB')
distance = Image.open(root / 'public/geo/coast-distance.png').convert('L')
assert not ImageChops.difference(mask, generator.paint(config, outlines)).getbbox()
domain = [-19000, -16000, 19000, 16000]
assert not ImageChops.difference(distance, generator.extend_waterline(distance, domain, config)).getbbox()


def shore_metres(x, z):
    # Match the triangular interpolation of elevationField used by loadGeography.
    col = (x + 19000) / 38000 * (distance.width - 1)
    row = (z + 16000) / 32000 * (distance.height - 1)
    i, j = math.floor(col), math.floor(row)
    u, v = col - i, row - j
    a, b, c, d = [distance.getpixel(p) for p in [(i, j), (i+1, j), (i, j+1), (i+1, j+1)]]
    sample = a + u*(b-a) + v*(c-a) if u+v <= 1 else d + (1-u)*(c-d) + (1-v)*(b-d)
    return (sample - 128) * 2


def sample(line):
    for (x,z), (ex,ez) in zip(line, line[1:]):
        count = math.ceil(math.hypot(ex-x, ez-z) / 5)
        for j in range(count):
            yield x+(ex-x)*j/count, z+(ez-z)*j/count
    yield line[-1]


def surface(x,z):
    x0, z0, x1, z1 = config['bounds']
    if not x0 <= x < x1 or not z0 <= z < z1:
        return (0, 0, 0)
    unit = config['metresPerPixel']
    return mask.getpixel((int((x-x0)/unit),int((z-z0)/unit)))


park = [p for key in ['parkWalk', 'parkBranch'] for p in sample(north[key])]
minimum = min(shore_metres(*p) for p in park)
road = [p for f in survey['roads'] for p in sample(f['points'])]
assert minimum > 3
assert all(max(surface(*p)) < 48 for p in road)
site_tests = [
    ('海洋三所', -3550, 4975, 0), ('白城', -2820, 5050, 0),
    ('珍珠湾西', -2210, 5535, 0), ('珍珠湾东', -1590, 5510, 0),
    ('书法广场', -1116, 5568, 0), ('曾厝垵', -360, 5994, 0),
    ('天泉湾', 120, 5991, 1), ('太阳湾', 1057, 5714, 0),
    ('标语对岸', 4610, 2750, 0), ('会展岸段', 5660, 1540, 0),
    ('观音山南', 7120, -1450, 0), ('观音山北', 7140, -2600, 0),
    ('五通', 6958, -4970, 0), ('短岬内侧', 6514, -5770, 0),
    ('五缘湾北', 4212, -5800, 0), ('五缘湾南', 5043, -5218, 0),
    ('曾厝垵西恢复砂面', -805, 5711, 0), ('太阳湾新增滩肩', 1080, 5750, 0),
    ('曾厝垵硬边', -873, 5716, 2), ('太阳湾硬边', 1084, 5726, 2),
    ('胡里山礁岸', -2464, 5370, 2),
]
site_rows=[]
for name, x, z, material in site_tests:
    colour = surface(x, z)
    assert colour[material] > 90 and shore_metres(x,z) > 0, (name, colour, shore_metres(x,z))
    site_rows.append({'site': name, 'xz': [x,z], 'colour': colour, 'shoreMetres': round(shore_metres(x,z),1)})
for name,x,z in [('湿地外沟泥岸',4903,-4985),('湿地内侧泥岸',4721,-4670)]:
    colour=surface(x,z)
    assert colour[0]<20 and colour[1]==colour[2]>180 and shore_metres(x,z)>0, (name,colour)
    site_rows.append({'site':name,'xz':[x,z],'colour':colour,'shoreMetres':round(shore_metres(x,z),1)})
gaps=[
    ('标语山侧', 4478, 2688), ('观音山施工带', 7160, -2080),
    ('香山游艇港', 6770, 446), ('五通码头', 6421, -5851),
    ('五缘湾湿地池', 4842, -4490), ('演武桥外侧', -3495, 5050),
    ('高崎岸线', -1800, -8410), ('东渡港岸', -5560, -1900),
    ('湿地折线桥旁开水', 4755, -4800), ('观音山北桥工区', 7160, -2210)
]
for name, x, z in gaps:
    assert max(surface(x,z)) < 20, (name, surface(x,z))
print(json.dumps({'regions':len(config['regions']), 'waterlineCorrections':config['shoreRevisions'],
    'beachMaskPixelDifferences': 0, 'roadCenterSamples':len(road), 'parkPathSamples':len(park),
    'parkMinimumDistanceInlandM':round(minimum,2), 'materials':site_rows,
    'unsandedChecks':[name for name,_,_ in gaps]}, ensure_ascii=False, indent=2))
