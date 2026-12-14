"""Rasterize the authored mainland beach polygons as sand, shingle, and rock."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / 'public/scenery/huandao-beaches.png'


def load_inputs():
    coast = ROOT / 'src/coast'
    config = json.loads((coast / 'beaches.json').read_text())
    survey = json.loads((coast / 'survey.json').read_text())
    north = json.loads((coast / 'north.json').read_text())
    outlines = {item['id']: item['points'] for item in survey['beaches']}
    outlines['north'] = north['sand']
    config['protectedRoads'] = [road['points'] for road in survey['roads']]
    return config, outlines


def paint(config, outlines):
    x0, z0, x1, z1 = config['bounds']
    step = config['metresPerPixel']
    size = ((x1 - x0) // step, (z1 - z0) // step)
    channels = {name: Image.new('L', size) for name in ('sand', 'shingle', 'rock')}
    draws = {name: ImageDraw.Draw(image) for name, image in channels.items()}

    def to_pixels(points):
        return [((x - x0) / step - .5, (z - z0) / step - .5) for x, z in points]

    cuts = []
    for region in config['regions']:
        points = region.get('polygon') or outlines[region['base']]
        # A matched green/blue value marks mud in the existing RGB atlas.
        materials = ('shingle', 'rock') if region['material'] == 'mud' else (region['material'],)
        if 'zRange' in region:
            low, high = region['zRange']
            part = Image.new('L', size)
            ImageDraw.Draw(part).polygon(to_pixels(points), 255)
            ymin, ymax = round((low - z0) / step), round((high - z0) / step)
            region_mask = part.crop((0, ymin, size[0], ymax))
            for material in materials:
                channels[material].paste(255, (0, ymin, size[0], ymax), region_mask)
        else:
            for material in materials:
                draws[material].polygon(to_pixels(points), 255)
        if region['material'] != 'sand' and 'polygon' in region:
            cuts.append(points)
    for polygon in config['clearings']:
        for draw in draws.values():
            draw.polygon(to_pixels(polygon), 0)
    for polygon in cuts:
        draws['sand'].polygon(to_pixels(polygon), 0)
    for line in config['protectedRoads']:
        for draw in draws.values():
            draw.line(to_pixels(line), fill=0, width=5)
    return Image.merge('RGB', [c.filter(ImageFilter.GaussianBlur(.55)) for c in channels.values()])


def extend_waterline(image, domain, config):
    """Merge only newly traced seaward land. Preserve the rest of the signed coast."""
    result = image.copy()
    regrade_pixels = set()
    x0, z0, x1, z1 = domain
    step_x, step_z = (x1 - x0) / image.width, (z1 - z0) / image.height
    for region in config['regions']:
        if region['id'] not in config['shoreRevisions']:
            continue
        points = region['polygon']
        xx, zz = zip(*points)
        lo_x, hi_x = math.floor((min(xx)-30-x0)/step_x), math.ceil((max(xx)+30-x0)/step_x)
        lo_z, hi_z = math.floor((min(zz)-30-z0)/step_z), math.ceil((max(zz)+30-z0)/step_z)
        edges = list(zip(points, points[1:] + points[:1]))
        for j in range(lo_z, hi_z):
            z = z0 + step_z*(j+.5)
            for i in range(lo_x, hi_x):
                x = x0 + step_x*(i+.5)
                before = image.getpixel((i,j))
                if before > 148 or before < 99:
                    continue
                inside, distance = False, 30.
                for (a,b),(c,d) in edges:
                    dx,dz = c-a,d-b
                    if (b > z) != (d > z) and x < a+(z-b)*dx/dz:
                        inside = not inside
                    scale = dx*dx+dz*dz
                    if not scale:
                        continue
                    t = max(0.,min(1.,((x-a)*dx+(z-b)*dz)/scale))
                    distance = min(distance,math.hypot(x-a-dx*t,z-b-dz*t))
                if inside or distance < 28:
                    value = round(128 + (.5 if inside else -.5)*distance)
                    result.putpixel((i,j),max(result.getpixel((i,j)),value))
                    if region['id'] in config.get('mergedShoreDistances', ()):
                        regrade_pixels.add((i,j))
    # The old and new shorelines are both inside the combined land mask. Using
    # the maximum of their distances alone leaves a false wet band where the
    # old coast ran, with a second berm between that band and the new sea edge.
    # Rebuild distances from the merged land/water edge in the edited area.
    # Use sign only to keep the merge repeatable with an already edited asset.
    edge_radius = 5
    land = result.point(lambda value: 255 if value >= 128 else 0).load()
    for i, j in regrade_pixels:
        sign = land[i,j]
        best = math.inf
        for y in range(j-edge_radius,j+edge_radius+1):
            for x in range(i-edge_radius,i+edge_radius+1):
                if land[x,y] == sign:
                    continue
                dx = max(0,abs(i-x)-.5)*step_x
                dz = max(0,abs(j-y)-.5)*step_z
                best = min(best,dx*dx+dz*dz)
        if math.isfinite(best):
            delta = max(1,round(.5*math.sqrt(best))) * (1 if sign else -1)
            result.putpixel((i,j),128+delta)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=ASSET)
    parser.add_argument('--coast-base', type=Path)
    parser.add_argument('--coast-output', type=Path, default=ROOT / 'public/geo/coast-distance.png')
    args = parser.parse_args()
    config, outlines = load_inputs()
    paint(config, outlines).save(args.output, optimize=True)
    if args.coast_base:
        domain = json.loads((ROOT / 'public/geo/manifest.json').read_text())
        bounds = [domain[k] for k in ('xmin','zmin','xmax','zmax')]
        extend_waterline(Image.open(args.coast_base).convert('L'), bounds, config).save(args.coast_output, optimize=True)


if __name__ == '__main__':
    main()
