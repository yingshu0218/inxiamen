"""Bake the surveyed sand, park and path channels for the Gulangyu ground shader."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[1]
site = json.loads((root / 'src/gulangyu-parks.json').read_text())
meta = json.loads((root / 'public/geo/manifest.json').read_text())['gulangyuDetail']
cell = 1.25
size = (round((meta['xmax'] - meta['xmin']) / cell), round((meta['zmax'] - meta['zmin']) / cell))


def pixels(points):
    return [((x - meta['xmin']) / cell - .5, (z - meta['zmin']) / cell - .5) for x, z in points]


sand, parks, paths = [Image.new('L', size) for _ in range(3)]
for beach in site['beaches']:
    ImageDraw.Draw(sand).polygon(pixels(beach['ring']), fill=255)
for park in site['parks']:
    ImageDraw.Draw(parks).polygon(pixels(park['ring']), fill=round(255 * park['blend']))
for path in site['paths']:
    ImageDraw.Draw(paths).line(pixels(path['points']), fill=255 if path['access'] == 'ticket' else 157,
                               width=max(1, round(path['width'] / cell)), joint='curve')

Image.merge('RGB', (sand.filter(ImageFilter.GaussianBlur(.9)), parks.filter(ImageFilter.GaussianBlur(2.3)),
                    paths.filter(ImageFilter.GaussianBlur(.43)))).save(
    root / 'public/scenery/gulangyu-parks.webp', lossless=True, method=6)
