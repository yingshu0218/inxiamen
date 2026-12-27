"""Check the shipped ground atlas, its geographic joins and the source traces."""
from itertools import combinations
import json
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory

from PIL import Image

root = Path(__file__).resolve().parents[1]
layout = json.loads((root/'src/coast/lot-atlas.json').read_text())
atlas = Image.open(root/'public/geo/coast-lots-v2.webp')
assert atlas.mode == 'RGBA' and max(atlas.size) <= 4096
panels = {}
for key, (x,z,w,h,u,v) in layout.items():
    assert 0 <= u < u+w <= atlas.width and 0 <= v < v+h <= atlas.height
    panel = panels[key] = atlas.crop((u,v,u+w,v+h))
    if key not in ('wutong', 'haitian'):
        assert panel.getpixel((w//2,h//2))[3] == 255, key

# Sampling can switch rectangles on either side of a shared extent.
shared = {}
for a,b in combinations(layout, 2):
    x,z,w,h,u,v = layout[a]
    X,Z,W,H,U,V = layout[b]
    assert u+w <= U or U+W <= u or v+h <= V or V+H <= v, (a,b)
    l,t,r,d = max(x,X),max(z,Z),min(x+w,X+W),min(z+h,Z+H)
    if l < r and t < d:
        first = panels[a].crop((l-x,t-z,r-x,d-z))
        second = panels[b].crop((l-X,t-Z,r-X,d-Z))
        assert first.tobytes() == second.tobytes(), (a,b)
        shared[frozenset((a,b))] = (r-l)*(d-t)
assert shared[frozenset(('wutong','gaolin-east'))] == 45753
assert shared[frozenset(('haitian','workshops'))] == 24099

# Wutong North is embedded in the existing panel. The old northern limit
# must no longer fade to the low-resolution base across the residential lot.
x,z = layout['wutong'][:2]
alpha = panels['wutong'].getchannel('A')
assert alpha.getpixel((5955-x,-5055-z)) == 255
assert alpha.crop((5800-x,-4905-z,6070-x,-4894-z)).getextrema() == (255,255)

with TemporaryDirectory() as tmp:
    texture = Path(tmp)/'lots.webp'
    trees = Path(tmp)/'belts.json'
    runpy.run_path(str(root/'tools/prepare-coastal-surface.py'))['bake'](texture, trees)
    assert Image.open(texture).tobytes() == atlas.tobytes(), 'rebuild coast-lots-v2.webp'
    assert trees.read_bytes() == (root/'src/coast/lot-belts.json').read_bytes()
print(len(panels), 'panels,', sum(shared.values()), 'shared texels, Wutong join and rebuild OK')
