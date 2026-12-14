"""Bake the two 787-9 operators from the bundled FlightGear neutral paint kit.

Run with --cache pointing to the extracted model-source.tar.xz. Requires
Assimp, NumPy, Pillow and aggdraw. The lettering uses the same macOS fonts as
prepare-dreamliner.py. Photographs are references only.
"""

import argparse
import runpy
from pathlib import Path

import aggdraw
import numpy as np
from dreamliner_paint import lettering
from PIL import Image, ImageDraw, ImageFilter

TOOLS = Path(__file__).resolve().parent
BUILDER = runpy.run_path(str(TOOLS / "prepare-dreamliner.py"))
OUT = BUILDER["OUTPUT"]
S = 4  # oversample the hand-drawn side elevation
RED, GOLD = "#ce161d", "#ffce21"
SKY, BLUE, NAVY = "#79c6ed", "#237abd", "#064c85"


def shape(im, color, commands):
    """Cubic paths in the common nose-to-tail elevation."""
    path = aggdraw.Path()
    for command in commands.split():
        op, *coords = command.split(",")
        numbers = [float(v) * S for v in coords]
        {"M": path.moveto, "L": path.lineto, "C": path.curveto, "Z": path.close}[op](*numbers)
    ctx = aggdraw.Draw(im)
    ctx.path(path, aggdraw.Brush(color))
    ctx.flush()


def label(im, text, font, box, color, starboard=False):
    x, y, w, h = box
    tile = lettering(text, font, (round(w * S), round(h * S)), color)
    if starboard:
        tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    im.paste(tile, (round(x * S), round(y * S)), tile)


def hainan(im, fonts, right):
    # Long forward ribbon, crossing the rear red field in two golden sweeps.
    shape(
        im,
        GOLD,
        "M,147,227 C,225,206,282,176,371,168 C,493,158,570,180,648,175 C,720,172,752,139,792,125 L,982,68 L,974,260 L,760,246 C,671,220,609,197,528,186 C,379,159,266,198,147,227 Z",
    )
    shape(
        im,
        RED,
        "M,147,227 C,219,204,282,175,369,168 C,463,160,552,181,646,172 C,716,165,744,137,785,126 L,940,8 L,967,153 C,926,191,818,216,737,219 C,658,212,590,184,510,177 C,371,161,268,193,147,227 Z",
    )
    # The stripe also wraps under the narrowing tail cone.
    shape(im, RED, "M,735,219 C,802,212,869,190,951,180 L,975,259 L,798,260 Z")
    shape(im, RED, "M,754,140 L,788,120 L,880,14 L,943,10 L,938,166 C,875,165,813,150,754,140 Z")
    # The second yellow streamer sweeps back up to the spine above door 4.
    shape(
        im,
        GOLD,
        "M,573,177 C,635,179,677,175,734,144 L,760,140 C,719,169,685,181,632,181 C,609,181,588,179,573,177 Z",
    )
    shape(im, RED, "M,609,177 C,665,175,700,162,728,146 L,738,144 C,701,167,659,179,609,177 Z")
    # Yellow arcs taper toward the leading edge. The lower scroll turns inward.
    shape(
        im,
        GOLD,
        "M,779,132 C,793,116,827,120,851,107 C,889,88,889,63,854,55 C,878,66,884,85,850,99 C,826,108,804,103,779,132 Z",
    )
    shape(
        im,
        GOLD,
        "M,794,113 C,825,103,869,100,875,78 C,878,68,868,59,854,55 C,880,72,866,86,845,92 C,830,98,810,97,794,113 Z",
    )
    shape(im, GOLD, "M,808,97 C,832,95,865,88,868,74 C,869,66,862,60,854,56 C,871,72,851,84,818,87 Z")
    shape(im, GOLD, "M,823,83 C,851,80,864,72,855,61 C,860,72,842,75,832,74 Z")
    shape(im, GOLD, "M,836,72 C,849,70,855,65,850,60 L,843,61 Z")
    shape(
        im,
        GOLD,
        "M,779,132 C,819,112,854,113,846,132 C,842,146,816,149,810,140 C,806,132,815,126,823,127 C,815,131,816,136,824,136 C,834,135,835,129,830,126 C,822,121,797,127,779,132 Z",
    )
    ImageDraw.Draw(im).rounded_rectangle(
        (742 * S, 159 * S, 760 * S, 190 * S), radius=2 * S, outline="#fff7e6", width=S
    )
    red = "#a31d25"
    label(im, "Hainan Airlines", fonts / "Arial Bold.ttf", (321, 155, 131, 12), red, right)
    label(im, "空航南海" if right else "海南航空", fonts / "Songti.ttc", (188, 154, 66, 13), red, right)
    # The small circular emblem precedes the Chinese titles on the port side.
    shape(
        im,
        red,
        "M,169,156 C,171,152,177,154,176,158 C,174,157,173,156,172,157 C,172,161,179,163,184,156 C,187,164,181,166,176,164 C,172,164,168,161,169,156 Z",
    )
    label(im, "B-7839", fonts / "Arial.ttf", (681, 151, 33, 5), "#401d20", right)
    label(im, "BOEING 787-9", fonts / "Arial Italic.ttf", (703, 178, 36, 4), "#481916", right)
    label(im, "DREAMLINER", fonts / "Arial Italic.ttf", (685, 191, 48, 6), "#fff0d5", right)


def southern(im, fonts, right):
    # Sky-blue forward feathers. White gaps remain between the pointed vanes.
    shape(
        im,
        SKY,
        "M,139,277 C,162,286,199,284,226,278 C,205,281,181,278,156,266 C,199,282,239,279,268,266 C,285,252,318,238,371,220 L,618,207 C,577,238,525,238,472,247 C,447,249,428,258,410,267 C,455,248,501,245,546,241 C,488,250,452,262,424,285 C,399,307,371,315,340,315 C,361,301,373,287,380,276 C,357,305,327,321,300,323 C,318,307,323,297,327,288 C,309,308,286,320,262,322 C,278,310,286,296,288,290 C,269,308,246,319,220,319 C,240,309,251,296,254,289 C,236,299,207,309,169,305 C,193,296,202,290,208,285 C,181,298,156,290,139,277 Z",
    )
    shape(
        im,
        SKY,
        "M,273,334 C,344,313,400,298,471,267 C,514,246,538,231,559,218 L,751,204 C,777,229,786,238,793,242 C,747,299,665,325,586,337 Z",
    )
    shape(
        im,
        "#ffffff",
        "M,391,292 C,461,232,517,231,565,231 C,613,231,660,259,698,232 C,687,248,674,248,669,250 C,689,249,709,240,721,232 C,713,246,691,255,667,257 C,635,263,607,258,578,255 C,521,248,485,261,461,277 C,478,272,493,270,506,269 C,462,284,457,296,434,305 Z",
    )
    shape(
        im,
        "#ffffff",
        "M,482,277 C,527,252,559,255,590,256 C,634,259,677,267,715,253 C,699,274,649,276,627,271 C,639,280,650,281,660,280 C,626,288,595,278,579,273 C,597,291,619,298,640,295 C,615,308,584,293,563,282 C,573,300,586,310,598,313 C,567,310,548,295,536,285 C,544,302,551,310,559,315 C,536,310,516,294,511,287 C,504,280,494,278,482,277 Z",
    )
    # A narrow white keyline divides the dark aft blue from the central blue.
    for color, off in [("#ffffff", -3), (BLUE, 0)]:
        shape(
            im,
            color,
            f"M,518,{336 + off} C,645,{323 + off},722,{287 + off},781,{231 + off} L,923,67 L,980,68 L,978,341 Z",
        )
    shape(im, NAVY, "M,556,334 C,658,325,737,296,793,277 C,855,255,893,248,954,246 L,970,341 Z")
    # Three crown buds, curled side petals and central white veins of the kapok.
    flower = "M,850,173 C,849,164,857,160,864,164 C,867,164,870,167,871,170 C,873,166,875,164,878,162 C,882,163,885,166,886,170 C,891,161,898,160,903,166 C,908,172,904,181,898,180 C,893,179,893,175,894,172 C,888,176,893,188,888,199 C,884,208,873,211,866,202 C,860,195,865,176,859,172 C,861,179,853,183,850,173 Z"
    # Draw a white silhouette beneath a slightly smaller red silhouette.
    shape(im, "#ffffff", flower)
    small = Image.new("RGBA", im.size)
    shape(small, "#cc1725", flower)
    rect = (847 * S, 158 * S, 909 * S, 212 * S)
    inner = small.crop(rect).resize((58 * S, 50 * S), Image.Resampling.LANCZOS)
    im.paste(inner, (849 * S, 160 * S), inner)
    for x, y in [(869, 159), (877, 155), (885, 158)]:
        d = ImageDraw.Draw(im)
        d.ellipse(
            ((x - 3.3) * S, (y - 3.3) * S, (x + 3.3) * S, (y + 3.3) * S),
            fill="#ca1624",
            outline="white",
            width=S,
        )
    for cmd in [
        "M,862,166 C,874,166,869,187,873,196 C,862,182,871,174,862,166 Z",
        "M,892,166 C,881,170,886,189,881,196 C,882,187,876,171,892,166 Z",
        "M,869,192 C,874,186,877,189,878,196 C,880,188,884,187,888,193 C,883,191,880,195,878,200 C,875,195,873,190,869,192 Z",
    ]:
        shape(im, "#ffffff", cmd)
    ImageDraw.Draw(im).rounded_rectangle(
        (760 * S, 246 * S, 778 * S, 277 * S), radius=2 * S, outline="#d6eeff", width=S
    )
    ink = "#164b79"
    label(
        im, "空航方南国中" if right else "中国南方航空", fonts / "Songti.ttc", (165, 244, 115, 12), ink, right
    )
    label(im, "CHINA SOUTHERN", fonts / "Times New Roman Bold.ttf", (323, 243, 97, 10), ink, right)
    label(im, "787", fonts / "Arial Black.ttf", (235, 274, 55, 16), "#005ba8", right)
    label(im, "B-1128", fonts / "Arial.ttf", (707, 246, 26, 5), ink, right)
    label(im, "BOEING 787-9", fonts / "Arial Italic.ttf", (785, 246, 31, 4), "#f8fbff", right)
    label(im, "DREAMLINER", fonts / "Arial Italic.ttf", (716, 284, 66, 6), "#e4f7ff", right)


def project(ink, vertices, coordinates, sample):
    """Interpolate object-space positions inside one original UV triangle."""
    size = ink.shape[0]
    a, b, c = coordinates * size - 0.5
    lo = np.maximum(0, np.floor(np.minimum(np.minimum(a, b), c)).astype(int))
    hi = np.minimum(size - 1, np.ceil(np.maximum(np.maximum(a, b), c)).astype(int))
    ab, ac = b - a, c - a
    det = ab[0] * ac[1] - ab[1] * ac[0]
    if abs(det) < 1e-6 or (lo > hi).any():
        return
    py, px = np.mgrid[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1]
    s = ((px - a[0]) * ac[1] - (py - a[1]) * ac[0]) / det
    t = ((py - a[1]) * ab[0] - (px - a[0]) * ab[1]) / det
    keep = (s >= -0.001) & (t >= -0.001) & (s + t <= 1.001)
    points = (
        vertices[0]
        + s[keep, None] * (vertices[1] - vertices[0])
        + t[keep, None] * (vertices[2] - vertices[0])
    )
    ink[py[keep], px[keep], :3] = sample(points)
    ink[py[keep], px[keep], 3] = 255


def tex(im, u, v):
    return im[np.clip(v.astype(int), 0, im.shape[0] - 1), np.clip(u.astype(int), 0, im.shape[1] - 1)]


def finish(base, ink, path):
    pigment = ink[:, :, :3]
    fringe = np.array(Image.fromarray(pigment).filter(ImageFilter.MinFilter(3)))
    bleed = np.where(ink[:, :, 3:] == 0, fringe, pigment)
    result = (np.asarray(base, dtype=np.uint16) * bleed // 255).astype(np.uint8)
    Image.fromarray(result).save(path, quality=94, method=6)


def make_skin(cache, fonts, body, airline):
    hu = airline == "hainan"
    drawings = []
    for right in [False, True]:
        im = Image.new("RGB", (1000 * S, 400 * S), "white")
        (hainan if hu else southern)(im, fonts, right)
        drawings.append(np.asarray(im))
    reg = "B-7839" if hu else "B-1128"
    wing = Image.new("RGB", (600, 130), "white")
    label_tile = lettering(reg, fonts / "Arial.ttf", (580, 112), "#252729")
    wing.paste(label_tile, (10, 9), label_tile)
    wing = np.asarray(wing)
    size = 4096
    ink = np.full((size, size, 4), 255, np.uint8)
    ink[:, :, 3] = 0
    for name, _, texture, pos, _, uv, faces in body:
        if texture != "787-9.png":
            continue
        xyz = BUILDER["basis"](pos)
        if name in (
            "lwingb",
            "rwingb",
            "lwinga",
            "rwinga",
            "lhobslatb",
            "rhobslatb",
            "lhobspoilerb",
            "rhobspoilerb",
        ):
            for tri in faces:
                points = xyz[tri]
                normal = np.cross(points[1] - points[0], points[2] - points[0])
                center = points.mean(0)
                if np.sign(center[0]) != np.sign(normal[1]) or abs(center[0]) < 12:
                    continue

                def wing_sample(p):
                    # Spanwise labels follow the local leading edge sweep.
                    x = p[:, 0]
                    u = (np.abs(x) - 15.0) / 5.6
                    v = (p[:, 2] - (0.70 * np.abs(x) - 8.9)) / 1.02
                    return tex(wing, u * 600, v * 130)

                project(ink, points, uv[tri], wing_sample)
            continue
        if not (
            name.startswith("fuselage")
            or name
            in (
                "aftcargodoor",
                "bulkcargodoor",
                "fwdcargodoor",
                "lhgearibdoor",
                "rhgearibdoor",
                "lhfnosedoor",
                "rhfnosedoor",
                "lhnosedoor",
                "rhnosedoor",
                "bodyfairing",
                "cac",
                "fin",
                "rudder",
            )
        ):
            continue
        for tri in faces:
            points = xyz[tri]
            drawing = drawings[int(points[:, 0].mean() > 0)]

            def side_sample(p, drawing=drawing):
                if hu:
                    return tex(drawing, (18 + (p[:, 2] + 29) * 14.74) * S, (205 - 14 * p[:, 1]) * S)
                return tex(drawing, (35 + (p[:, 2] + 29) * 14.7) * S, (296 - 15 * p[:, 1]) * S)

            project(ink, points, uv[tri], side_sample)
    base = (
        Image.open(cache / "Models/787-9.png").convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    )
    finish(base, ink, OUT / (airline + ".webp"))


def make_engines(cache, fonts):
    size = 2048
    stamp = Image.new("RGB", (256, 256), "white")
    draw = ImageDraw.Draw(stamp)
    draw.ellipse((8, 8, 248, 248), fill="#16477f")
    draw.ellipse((22, 22, 234, 234), outline="white", width=12)
    monogram = lettering("GE", fonts / "SnellRoundhand.ttc", (179, 143), "white")
    mask = monogram.getchannel("A").filter(ImageFilter.MaxFilter(7))
    stamp.paste("white", (37, 54, 37 + mask.width, 54 + mask.height), mask)
    stamp = np.asarray(stamp)
    ink = np.full((size, size, 4), 255, np.uint8)
    ink[:, :, 3] = 0
    for name, _, _, pos, _, uv, faces in BUILDER["import_meshes"](cache, "GEnx.ac"):
        if name not in ("no1enge", "no2enge"):
            continue
        xyz = BUILDER["basis"](pos)
        for tri in faces:
            pts = xyz[tri]
            if pts[:, 2].min() > -6.7 or pts[:, 2].max() < -8.4:
                continue
            side = np.sign(pts[:, 0].mean() - (-9.4 if name == "no1enge" else 9.4))

            def sample(p, side=side):
                return tex(
                    stamp, (0.5 - side * (p[:, 2] + 7.24) / 0.66) * 256, (0.5 - (p[:, 1] + 1.02) / 0.66) * 256
                )

            project(ink, pts, uv[tri], sample)
    base = Image.open(cache / "Models/GEnx.png").convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    finish(base, ink, OUT / "ge-nacelles.webp")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--fonts", type=Path, default=Path("/System/Library/Fonts/Supplemental"))
    args = parser.parse_args()
    body = BUILDER["import_meshes"](args.cache, "787-9.ac")
    for airline in ["hainan", "china-southern"]:
        make_skin(args.cache, args.fonts, body, airline)
    make_engines(args.cache, args.fonts)
