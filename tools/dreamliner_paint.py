"""Wrap B-7838's side elevations around the FlightGear 787-9 neutral paint kit.

Dimensions in metres, +X starboard, -Z forward. Reference views and the
limits of the reconstruction are listed in docs/acceptance/aircraft-01.md.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps


PX = 168
Z0, YTOP = -32, 4
NAVY = "#0b2d64"
WHITE = "#ffffff"


def lettering(text, font, size, ink):
    """Also used by the other operators' paint kits."""
    face = ImageFont.truetype(str(font), 144)
    l, t, r, b = face.getbbox(text)
    tile = Image.new("RGBA", (r-l+4, b-t+4))
    ImageDraw.Draw(tile).text((2-l, 2-t), text, font=face, fill=ink)
    return tile.resize(size, Image.Resampling.LANCZOS)


def word(text, font, size, ink, tracking=0):
    face = ImageFont.truetype(str(font), 200, index=2 if font.suffix == ".ttc" else 0)
    tile = Image.new("RGBA", ((260+tracking)*len(text), 320))
    draw = ImageDraw.Draw(tile)
    x = 4
    for ch in text:
        draw.text((x, 6), ch, font=face, fill=ink)
        x += face.getlength(ch)+tracking
    return tile.crop(tile.getbbox()).resize(size, Image.Resampling.LANCZOS)


def fonts_for_titles(fonts):
    if (fonts / "Arial.ttf").exists():
        return (fonts / "Arial.ttf", fonts / "Arial Bold.ttf", fonts / "Songti.ttc")
    latin = Path("/usr/share/fonts/truetype/liberation")
    return (latin / "LiberationSans-Regular.ttf", latin / "LiberationSans-Bold.ttf",
            Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"))


def egret(width, height, color):
    """A forward beak, a low neck and the two swept tips of the white egret."""
    tile = Image.new("RGBA", (width, height))
    points = [(0., 0.)]
    for c1, c2, end in [
        ((.06,.025), (.10,.065), (.135,.044)),
        ((.19,.02), (.285,.43), (.435,.447)),
        ((.54,.465), (.57,.26), (.607,.066)),
        ((.72,.058), (.87,.095), (1,.085)),
        ((.83,.244), (.67,.64), (.733,.81)),
        ((.77,.927), (.906,.873), (.99,.805)),
        ((.848,1.089), (.664,1.063), (.527,.841)),
        ((.333,.551), (.24,.23), (0.,0.)),
    ]:
        t = np.linspace(0, 1, 30)[1:, None]
        points.extend((1-t)**3*np.asarray(points[-1]) + 3*t*(1-t)**2*c1 + 3*t*t*(1-t)*c2 + t**3*end)
    ImageDraw.Draw(tile).polygon([tuple(p) for p in np.array(points)*(width-1, height-1)], color)
    return tile


def titles(fonts):
    regular, bold, chinese = fonts
    latin = Image.new("RGBA", (1200, 180))
    latin.alpha_composite(word("XIAMEN", bold, (844, 180), NAVY, 18))
    latin.alpha_composite(word("AIR", regular, (329, 180), NAVY, 18), (871, 0))
    return (egret(420, 154, "#008ad1"), word("厦门航空", chinese, (700, 136), NAVY, 17), latin)


def alliance_badge(font):
    badge = Image.new("RGBA", (420, 420))
    pen = ImageDraw.Draw(badge)
    pen.arc((55, 60, 411, 407), -34, 165, fill=NAVY, width=14)
    for j, ch in enumerate("SKYTEAM"):
        a = np.radians(-78 + j*18)
        symbol = word(ch, font, (30, 41), NAVY).rotate(-np.degrees(a), expand=True,
                                                        resample=Image.Resampling.BICUBIC)
        badge.alpha_composite(symbol, (int(210 + 182*np.sin(a) - symbol.width/2),
                                       int(210 - 182*np.cos(a) - symbol.height/2)))
    wave = [(int(214+119*np.cos(t)), int(225+44*np.sin(2*t))) for t in np.linspace(0, 2*np.pi, 170)]
    pen.line(wave, fill=NAVY, width=13)
    for shift in (-34, 32):
        pen.line([(int(214+121*t), int(225+47*np.sin(t*np.pi)+shift))
                  for t in np.linspace(-1, 1, 128)], fill=NAVY, width=12)
    return badge


def dreamliner(font):
    tile = Image.new("RGBA", (1000, 196))
    tile.alpha_composite(word("LINER", font, (399, 80), WHITE, 20), (601, 58))
    pen = ImageDraw.Draw(tile)
    pen.ellipse((389, 3, 577, 193), fill=WHITE)
    pen.ellipse((374, 11, 548, 186), fill=(255, 255, 255, 0))
    # The crescent curls around the M.
    tile.alpha_composite(word("DREAM", font, (509, 80), WHITE, 20), (0, 58))
    return tile


def profile(z, stations, values):
    """C1 Hermite interpolation, avoiding straight segments across the curved hull."""
    slopes = np.gradient(values, stations)
    a = np.clip(np.searchsorted(stations, z)-1, 0, len(values)-2)
    step = np.diff(stations)[a]
    t = np.clip((z-np.asarray(stations)[a])/step, 0, 1)
    return (np.asarray(values)[a]*(1+2*t)*(1-t)**2 + np.asarray(values)[a+1]*(3-2*t)*t**2
            + step*t*(1-t)*(slopes[a]*(1-t) - slopes[a+1]*t))


def ribbons(z, y):
    """Light nose ribbon, blue aft lobe and two tapering white pinstripes."""
    edge = profile(z, [-32,-31,-29,-25,-21,-15,-10,-5,1,6,11,16,20,23,26],
                   [-1.17,-1.31,-1.44,-1.60,-1.56,-1.24,-.76,-.32,-.11,-.04,-.08,-.29,-.7,-1.29,-2.1])
    lower = profile(z, [-32,-29,-24,-18,-11,-7,-3,1,5,10,14,18],
                    [-2.16,-2.38,-2.49,-2.29,-1.66,-1.34,-1.47,-1.7,-2.06,-2.46,-2.9,-3.52])
    hem = profile(z, [-32,-29,-22,-15,-9,-4,0,4,7,10,13,15,18],
                  [-3.32,-3.16,-2.88,-2.56,-2.15,-1.97,-1.90,-1.99,-2.12,-2.32,-2.53,-2.83,-3.44])
    # Evaluate the curves one row at a time to bound peak memory during the bake.
    image = np.full((len(y), len(z), 3), 255, np.uint8)
    for row, height in zip(image, y):
        depth = edge-height
        if depth.max() < 0:
            continue
        def mix(a, b, t):
            return np.asarray(a) + np.clip(t, 0, 1)[:, None]*(np.asarray(b)-a)

        blue = mix([0,150,224], [0,64,137], depth/2.91)
        aqua = mix([102,207,236], [0,161,215], depth/1.18)
        aqua = mix(aqua, [0,173,230], (z+14)/12)
        # The returning white sweep folds towards the keel behind the wing.
        split = 4.7 + 2.65*depth - .31*depth**2
        panel = mix(aqua, blue, (z-split+.03)/.06)
        gap = np.clip((z+31)/7, 0, 1)*np.clip((1-z)/7, 0, 1)
        panel = np.where((height < lower)[:, None],
                         np.where((height > lower-.205*gap)[:, None], 255,
                                  mix(blue, panel, (z-1)/3)), panel)
        bottom = mix([0,62,143], [6,31,86], (z+20)/17)
        stripe = .185*np.clip((z+21)/9,0,1)*np.clip((15-z)/7,0,1)
        under = np.where((height > hem-stripe)[:, None], 255, bottom)
        panel = np.where((height < hem)[:, None], under, panel)
        row[depth >= 0] = panel[depth >= 0]
    return Image.fromarray(image)


def elevations(fonts):
    regular, bold, _ = fonts
    mark, chinese, latin = titles(fonts)
    hull = ribbons(np.arange(64*PX)/PX+Z0, YTOP-np.arange(8*PX)/PX)
    fin = Image.new("RGB", (12*PX, 12*PX), "#0087cf")
    for side in [-1, 1]:
        paint = hull.copy()
        tail = fin.copy()

        def place(tile, z, y, w, h, surface=paint, *, forward=False):
            tile = tile.resize((round(w*PX), round(h*PX)), Image.Resampling.LANCZOS)
            if side > 0 and not forward:
                tile = ImageOps.mirror(tile)
            start, top = (18, 12) if surface is tail else (Z0, YTOP)
            surface.paste(tile, (round((z-start)*PX-tile.width/2), round((top-y)*PX-tile.height/2)), tile)

        # Titles read left to right on BOTH sides. Only the two birds face forward.
        place(mark, -19.43, 1.68, 2.45, .75, forward=True)
        place(chinese, -15.66, 1.68, 4.16, .70)
        place(latin, -8.95, 1.68, 6.41, .65)
        place(alliance_badge(regular), -27.04, .79, .82, .86)
        place(word("B-7838", bold, (352, 72), "#171e2b", 5), 16.41, 1.67, 1.48, .29)
        place(word("BOEING 787-9", bold, (470, 50), "#242e39", 10), 20.45, 1.7, 1.93, .16)
        place(dreamliner(regular), 14.84, -.75, 4.45, .87)
        logo = egret(810, 310, WHITE)
        place(logo, 25.52, 5.78, 4.06, 1.55, tail, forward=True)
        yield side, (np.asarray(paint), np.asarray(tail))



def sample(tile, u, v):
    return tile[np.clip((v*len(tile)).astype(int), 0, len(tile)-1),
                np.clip((u*tile.shape[1]).astype(int), 0, tile.shape[1]-1)]


def apply_livery(parts, source, output, fonts):
    fonts = fonts_for_titles(fonts)
    # Twice the final resolution for the fine printing, including wing markings.
    size = 8192
    body = dict(elevations(fonts))
    regular, bold, chinese = fonts
    wing = []
    for text, font in [("厦门航空", chinese), ("B-7838", regular)]:
        panel = Image.new("RGB", (970, 210), WHITE)
        label = word(text, font, panel.size, "#252b35", 18)
        panel.paste(label, mask=label)
        wing.append(np.asarray(panel))
    gear = Image.new("RGB", (512, 228), "#047cc2")
    number = word("38", bold, (154, 122), WHITE)
    gear.paste(number, (154, 53), number)
    gear = np.asarray(gear)
    ink = np.full((size, size, 4), 255, np.uint8)
    ink[:, :, 3] = 0
    for name, xyz, uv, faces in parts:
        fin = name in ("fin", "rudder")
        aerofoil = name.startswith(("lwing", "rwing"))
        for tri in faces:
            vertices = xyz[tri]
            if aerofoil:
                normal = np.cross(vertices[1]-vertices[0], vertices[2]-vertices[0])
                if abs(normal[1]) < 1e-6:
                    continue
            coords = uv[tri] * size - .5
            lo = np.maximum(0, np.floor(coords.min(0)).astype(int))
            hi = np.minimum(size-1, np.ceil(coords.max(0)).astype(int))
            a, b, c = coords
            ab, ac = b-a, c-a
            det = ab[0]*ac[1] - ab[1]*ac[0]
            if abs(det) < 1e-5 or (lo > hi).any():
                continue
            py, px = np.mgrid[lo[1]:hi[1]+1, lo[0]:hi[0]+1]
            s = ((px-a[0])*ac[1]-(py-a[1])*ac[0])/det
            t = ((py-a[1])*ab[0]-(px-a[0])*ab[1])/det
            keep = (s >= -.002) & (t >= -.002) & (s+t <= 1.002)
            if not keep.any():
                continue
            pt = vertices[0] + s[keep,None]*(vertices[1]-vertices[0]) + t[keep,None]*(vertices[2]-vertices[0])
            side = 1 if vertices[:,0].mean() > 0 else -1
            x, y, z = pt.T
            if aerofoil:
                # Port below and starboard above carry the registration.
                # The complementary panels carry the operator, read tip to root.
                span = np.abs(x)
                v = (z-.62*span+9.93)/1.23
                u = (span-14.98+.42*(v-.5))/5.43
                reg = side*normal[1] > 0
                color = sample(wing[int(reg)], u if reg else 1-u, v)
                color[(u < 0) | (u >= 1) | (v < 0) | (v >= 1)] = 255
            elif name in ("lhnosedoor", "rhnosedoor"):
                # Flat on the underside when closed. The hinge is on the outer edge.
                color = sample(gear, .5-side*(z+26.52)/1.31, 1-np.abs(x)/.57)
            elif fin:
                color = sample(body[side][1], (z-18)/12, (12-y)/12)
            else:
                color = sample(body[side][0], (z-Z0)/64, (YTOP-y)/8)
            ink[py[keep], px[keep], :3] = color
            ink[py[keep], px[keep], 3] = 255

    # Downsample in premultiplied alpha. Bleed ONLY into unoccupied texels;
    # the old min filter also thickened every letter and ate white strokes.
    layer = Image.fromarray(ink).resize((4096, 4096), Image.Resampling.BOX)
    pigment = layer.convert("RGB")
    empty = layer.getchannel("A").point(lambda a: 0 if a else 255)
    pigment.paste(WHITE, (0, 0, *pigment.size), empty)
    pigment.paste(pigment.filter(ImageFilter.MinFilter(5)), mask=empty)
    base = Image.open(source).convert("RGB").resize(pigment.size, Image.Resampling.LANCZOS)
    result = (np.asarray(base).astype(np.uint16)*np.asarray(pigment) // 255).astype(np.uint8)
    Image.fromarray(result).save(output, quality=95, subsampling=0, optimize=True)
