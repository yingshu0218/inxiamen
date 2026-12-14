"""Pack the three production terrain masks without resampling their source texels."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / "public/scenery/terrain-masks.png"
LAYOUT = ROOT / "src/terrain-mask-atlas.json"
PARK_LAYOUT = ROOT / "src/parks/island-base/atlas.json"
PARK_TILE_SIZE = 512
GUTTER = 32
SIZE = (4000, 3040)

# The mainland parks already have their own tiled coordinate system.
# Keep that whole image, including its base and path channels, intact.
SOURCES = {
    "huandao": ("public/scenery/huandao-beaches.png", (0, 0, 2400, 2640), False),
    "mainlandParks": ("public/geo/island-park-bases.png", (2400, 0, 4000, 1600), False),
    "gulangyu": ("public/scenery/gulangyu-parks.webp", (2400, 1600, 4000, 3040), True),
}


def pad(image):
    width, height = image.size
    g = GUTTER
    output = Image.new("RGB", (width + 2 * g, height + 2 * g))
    # Replicate clamped source edges. These gutters also isolate mipmap samples.
    for x, l, r, w in [(0, 0, 1, g), (g, 0, width, width), (g + width, width - 1, width, g)]:
        for y, t, b, h in [(0, 0, 1, g), (g, 0, height, height), (g + height, height - 1, height, g)]:
            section = image.crop((l, t, r, b))
            output.paste(section.resize((w, h), Image.Resampling.NEAREST), (x, y))
    return output


def pack():
    packed = Image.new("RGB", SIZE)
    regions = {}
    for name, (path, slot, trim) in SOURCES.items():
        image = Image.open(ROOT / path).convert("RGB")
        if name == "mainlandParks":
            parks = json.loads(PARK_LAYOUT.read_text())
            expected = (parks["columns"] * PARK_TILE_SIZE, parks["rows"] * PARK_TILE_SIZE)
            if image.size != expected:
                raise ValueError(f"{path} is out of sync with its tile layout: expected {expected}")
            for index, site in enumerate(parks["sites"]):
                if site["tile"] != [index % parks["columns"], index // parks["columns"]]:
                    raise ValueError(f"Non-sequential park atlas tile: {site['id']}")
        content = image.getbbox()
        left, top, right, bottom = content if trim and content else (0, 0, *image.size)
        # Keep black pixels past the cropped mask's edge for filtering near
        # the old UV boundary. The discarded part of the source is all zero.
        if trim:
            left, top = max(0, left - 2), max(0, top - 2)
            right, bottom = min(image.width, right + 2), min(image.height, bottom + 2)
        crop = image.crop((left, top, right, bottom))
        x, y, x_end, y_end = slot
        tile = pad(crop)
        if tile.width > x_end - x or tile.height > y_end - y:
            raise ValueError(f"{path} no longer fits its atlas slot at native resolution")
        packed.paste(tile, (x, y))
        regions[name] = {
            "sourceSize": list(image.size),
            "crop": [left, top, right, bottom],
            "origin": [x + GUTTER, y + GUTTER],
        }
    return packed, {"size": list(SIZE), "regions": regions}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare the checked-in atlas against current source masks")
    args = parser.parse_args()
    packed, layout = pack()
    if args.check:
        assert json.loads(LAYOUT.read_text()) == layout, "Terrain mask coordinates are stale"
        actual = Image.open(ASSET).convert("RGB")
        assert actual.size == packed.size and not ImageChops.difference(actual, packed).getbbox(), "Terrain mask atlas is stale"
    else:
        packed.save(ASSET, optimize=True)
        LAYOUT.write_text(json.dumps(layout, indent=2) + "\n")
    print({name: data["sourceSize"] for name, data in layout["regions"].items()})
