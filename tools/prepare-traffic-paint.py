"""Generate the shared 737-800/A321neo observer atlas, in air-traffic-model.js UV order."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from dreamliner_paint import WHITE, alliance_badge, egret, fonts_for_titles, ribbons, titles, word


FONTS = fonts_for_titles(Path("/System/Library/Fonts/Supplemental"))
OUT = Path(__file__).resolve().parents[1] / "public/aircraft/xiamenair-traffic.webp"
W, H = 2048, 1280
S = 2
GLASS = "#112233"


def side_view(neo, starboard):
    length = 44.51 if neo else 39.5
    image = ribbons(np.linspace(-32.2, 32.2, 2000*S), np.linspace(3.45, -3.45, 224*S))
    pen = ImageDraw.Draw(image)

    def xy(z, y):
        return (round(z*2000*S/length), round((2.4-y)*224*S/4.8))

    def stamp(tile, z, y, w, h, lettering=True):
        if starboard and lettering:
            tile = ImageOps.mirror(tile)
        tile = tile.resize((round(2000*S*w/length), round(224*S*h/4.8)), Image.Resampling.LANCZOS)
        x, v = xy(z, y)
        image.paste(tile, (x-tile.width//2, v-tile.height//2), tile)

    # Nose station, heights and exit patterns differ even in distant traffic.
    # The upper edge follows the sloping crown at stations 1.54 and 2.94.
    # Leave a thin centre pillar when mirrored onto the other side.
    glass = ([(1.36,.37),(1.59,.809),(2.05,1.011),(2.40,.91),(2.40,.34)] if neo else
             [(1.53,.33),(1.66,.617),(2.20,.867),(2.53,.78),(2.29,.26)])
    for poly in [glass, ([(2.48,.91),(2.94,.91),(2.94,.34),(2.48,.34)] if neo else
                         [(2.62,.78),(3.11,.8),(3.07,.56),(2.38,.28)]),
                 ([(3.02,.91),(3.49,.91),(3.45,.35),(3.02,.35)] if neo else [])]:
        if poly:
            pen.polygon([xy(*point) for point in poly], fill=GLASS)
    doors = [(5.0, .96), (26.98, .88), (36.77, .96)] if neo else [(4.65,.78),(31.45,.75)]
    exits = (18.83,19.69) if neo else (16.11,17.05)
    for z, width in doors:
        pen.rounded_rectangle([xy(z-width/2,1.15), xy(z+width/2,-.91)], .13*S*42,
                              outline="#9da3aa", width=2*S)
        pen.rounded_rectangle([xy(z-.053,.48),xy(z+.053,.33)], 4, fill=GLASS)
        pen.line([xy(z-.12,.18),xy(z+.12,.18)], fill="#785858", width=3*S)
        pen.line([xy(z-width/2,-.91),xy(z+width/2,-.91)], fill="#4c535d", width=S*3)
    for z in exits:
        pen.rounded_rectangle([xy(z-.30,.91), xy(z+.30,-.39)], .10*S*42,
                              outline="#9da3aa", width=2*S)
    windows = np.arange(6.18,35.33,.543) if neo else np.arange(6.19,29.93,.522)
    for z in [*windows, *exits]:
        if any(abs(d-z) < w/2+.19 for d,w in doors) or (z not in exits and min(exits)-.46 < z < max(exits)+.46):
            continue
        pen.rounded_rectangle([xy(z-.122,.72),xy(z+.122,.37)], .096*S*42, fill=GLASS,
                              outline="#71818b", width=S)
    mark, cn, en = titles(FONTS)
    start = 8.2 if neo else 6.64
    stamp(mark, start, 1.21, 1.81, .58, False)
    stamp(cn, start+2.58, 1.21, 3.08, .49)
    stamp(en, start+6.57, 1.21, 4.55, .45)
    stamp(alliance_badge(FONTS[0]), 3.85 if neo else 3.54, .53, .56, .57)
    number, model = ("B-32E5","AIRBUS A321neo") if neo else ("B-6483","BOEING 737-800")
    stamp(word(number, FONTS[1], (300, 58), GLASS, 12), doors[-1][0]-2.59, 1.12, 1.52, .254)
    stamp(word(model, FONTS[1], (400, 46), GLASS, 5), doors[-1][0]+1.54, 1.1, 1.63, .157)
    return image.resize((2000,224), Image.Resampling.LANCZOS)


def intake():
    fan = Image.new("RGB", (320,320), "#0d1822")
    pen = ImageDraw.Draw(fan)
    for a in np.linspace(0,2*np.pi,22,endpoint=False):
        pen.polygon([(160+r*np.cos(a+da),160+r*np.sin(a+da))
                     for r,da in [(26,0),(112,.25),(160,.51),(160,.58),(108,.36),(26,.25)]],
                    fill="#425163")
    pen.ellipse((121,121,199,199),fill="#17202e",outline="#687580",width=4)
    pen.line([(160+5*t*np.cos(t),160+5*t*np.sin(t)) for t in np.linspace(0,6.6,60)],
             fill=WHITE,width=6)
    return fan


def build():
    atlas = Image.new("RGB", (W,H), WHITE)
    for i in range(4):
        atlas.paste(side_view(i >= 2, i % 2), (24, i*224))
    for i in range(2):
        x = i*528
        # 40 pixels/m, 12.8 m aft section, origin at the exhaust (y=0).
        atlas.paste("#0088d2", (x,896,x+512,H))
        center = (x+512-round(3.7*40), H-round((4.23 if i else 4.56)*40))
        mark = egret(137,52,WHITE)
        atlas.paste(mark, (center[0]-68,center[1]-26), mark)
    atlas.paste(intake(), (1104,928))
    # Wheel caps. Sidewalls and struts use the neutral patch to the right.
    pen = ImageDraw.Draw(atlas)
    for radius, color in [(135,"#232931"),(85,"#707b83"),(76,"#c3cace"),(54,"#404750"),(23,"#9ca4aa")]:
        pen.ellipse((1600-radius,1088-radius,1600+radius,1088+radius),fill=color)
    for angle in np.arange(8)*np.pi/4:
        x,y = 1600+43*np.cos(angle),1088+43*np.sin(angle)
        pen.ellipse((x-8,y-8,x+8,y+8),fill="#afb7ba")
    atlas.save(OUT, quality=94, method=6)


if __name__ == "__main__":
    build()
