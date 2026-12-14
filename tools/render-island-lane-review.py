"""Draw the two mesh snapshots from check-island-footprints.mjs --plot=DIR."""

import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument("mesh_dir", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
W, H = 640, 310
im = Image.new("RGB", (W * 2 + 54, 2 * H + 148), "#f6f4ed")
draw = ImageDraw.Draw(im)


def font(size):
    for name in [
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "NotoSansCJK-Regular.ttc",
        "DejaVuSans.ttf",
    ]:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


draw.text((18, 10), "鼓浪屿普通民居 · 同范围屋面复核", fill="#273a39", font=font(24))
for j, (site, label, cx, cz, elevation, scale) in enumerate(
    [
        ("kangtai", "康泰路支巷 · 12 栋", -6844, 3435, 10, 4.3),
        ("gongping", "公平路台地 · 9 栋", -6495, 3696, 38, 4.2),
    ]
):
    for i, (when, title) in enumerate([("before", "原普通楼"), ("after", "本轮实作")]):
        ox = 17 + i * (W + 19)
        oy = 75 + j * (H + 40)
        draw.text((ox, oy - 26), label + "　/　" + title, fill="#293c39", font=font(19))
        panel = Image.new("RGB", (W * 2, H * 2), "#dcdfcc")
        pen = ImageDraw.Draw(panel)

        def plane(x, y, z):
            # A fixed orthographic camera looking north and down. +z is south.
            return (
                (W / 2 + (x - cx) * scale) * 2,
                (H / 2 + ((z - cz) * 0.81 - (y - elevation) * 0.586) * scale) * 2,
            )

        faces = json.loads((args.mesh_dir / f"{site}-{when}.json").read_text())
        faces.sort(key=lambda a: sum(a[k] * 0.586 + a[k - 1] * 0.81 for k in [3, 6, 9]))
        for color, *v in faces:
            pen.polygon([plane(*v[k : k + 3]) for k in [0, 3, 6]], fill="#" + color)
        im.paste(panel.resize((W, H), Image.Resampling.LANCZOS), (ox, oy))
draw.text(
    (17, im.height - 28),
    "普通建城函数输出的三角面，固定正交投影与光向；省略植被、地面贴图及着色器。地图数据 © OpenStreetMap 贡献者。",
    fill="#41524e",
    font=font(15),
)
im.save(args.output, quality=91)
