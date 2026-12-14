"""Add three surveyed shore corrections to the existing island-only ground texture."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[1]
source = root / 'public/scenery/gulangyu-ground.webp'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--input', type=Path, default=source)
parser.add_argument('--output', type=Path, default=source)
args = parser.parse_args()

meta = json.loads((root / 'public/geo/manifest.json').read_text())['gulangyuDetail']
survey = json.loads((root / 'src/gulangyu-beaches.json').read_text())
image = Image.open(args.input).convert('RGBA')
plant, sand, rock, shade = image.split()
width, height = image.size
scale_x = width / (meta['xmax'] - meta['xmin'])
scale_z = height / (meta['zmax'] - meta['zmin'])


def pixels(points):
    return [((x - meta['xmin']) * scale_x - .5, (z - meta['zmin']) * scale_z - .5) for x, z in points]


def overlay(rings, level, blur):
    mask = Image.new('L', image.size)
    draw = ImageDraw.Draw(mask)
    for ring in rings:
        draw.polygon(pixels(ring), fill=level)
    return mask.filter(ImageFilter.GaussianBlur(blur))


# The packed park mask still supplies the authored public paths and older
# survey. Here the island-local base channels add the new graded sand edge,
# coastal canopy and natural-rock tint. Preserve the baked shade channel.
reef = overlay([survey['mixedReef']], 245, 1.05)
edge = overlay([profile['ring'] for profile in survey['profiles']], 235, .95)
new_sand = ImageChops.darker(ImageChops.lighter(sand, edge), ImageChops.invert(reef))
new_rock = ImageChops.lighter(rock, reef)

foliage = Image.new('L', image.size)
draw = ImageDraw.Draw(foliage)
for rows in survey['plants'].values():
    for x, z, h, _ in rows:
        radius = h * .55
        draw.ellipse(pixels([(x-radius, z-radius), (x+radius, z+radius)]), fill=200)
new_plant = ImageChops.lighter(plant, foliage.filter(ImageFilter.GaussianBlur(1.05)))
Image.merge('RGBA', (new_plant, new_sand, new_rock, shade)).save(args.output, lossless=True, method=5)
