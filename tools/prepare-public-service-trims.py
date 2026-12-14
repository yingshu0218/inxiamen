# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Match authored service buildings against ordinary meshes emitted before site overrides.

node tools/check-island-footprints.mjs --before-service-sites --service-bodies=/tmp/service-before.json
uv run tools/prepare-public-service-trims.py /tmp/service-before.json [--write]
"""

import argparse
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

from shapely import STRtree, get_parts, union_all
from shapely.geometry import Polygon

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("bodies", type=Path)
parser.add_argument(
    "--write",
    action="store_true",
    help="Update generated retire records in the shared site data",
)
args = parser.parse_args()
path = Path(__file__).resolve().parents[1] / "src/public-service-sites.json"
original = path.read_bytes()
sites = json.loads(original)
snapshot = json.loads(args.bodies.read_bytes())
if (
    not isinstance(snapshot, dict)
    or snapshot.get("stage") != "before-public-service-sites"
):
    parser.error("需要 --before-service-sites 输出，已去重的楼体不能用于生成撤换表")
rows = snapshot["bodies"]
poly = lambda rings: Polygon(rings[0], rings[1:])
bodies = [poly(b["rings"]).buffer(0) for b in rows]
tree = STRtree(bodies)
report = {}
for site in sites:
    authored = [*site["buildings"], *site.get("reserved", [])]
    manual = [
        r for r in site.get("retire", []) if r.get("generator") != "ordinary-footprints"
    ]
    rules = []
    removed = trimmed = 0
    retained = 0.0
    for base in sorted({item.get("base", 0) for item in authored}):
        masks = [
            poly(item["rings"]) for item in authored if item.get("base", 0) == base
        ]
        area = union_all(masks)
        for i in sorted(tree.query(area)):
            b = rows[i]
            if b.get("authored") or abs(b["base"] - base) > 0.01:
                continue
            if any(
                r["rings"] == b["rings"] and r.get("base", 0) == base for r in manual
            ):
                continue
            body = bodies[i]
            if body.intersection(area).area <= 0.01:
                continue
            rule = {"generator": "ordinary-footprints", "rings": b["rings"]}
            if base:
                rule["base"] = base
            # Small digitisation differences in a one-to-one match do not constitute another wing.
            same = any(
                body.intersection(p).area / body.union(p).area >= 0.94
                and body.hausdorff_distance(p) <= 2
                for p in masks
            )
            if same or area.covers(body):
                removed += 1
            else:
                rest = [
                    p
                    for p in get_parts(body.difference(area))
                    if p.geom_type == "Polygon" and p.area > 0.01
                ]
                rule["keep"] = [
                    [list(r.coords)[:-1] for r in [p.exterior, *p.interiors]]
                    for p in rest
                ]
                retained += sum(p.area for p in rest)
                trimmed += 1
            rules.append(rule)
    if rules or manual:
        site["retire"] = [*manual, *rules]
    else:
        site.pop("retire", None)
    report[site["id"]] = dict(
        claims=len(authored),
        removed=removed,
        trimmed=trimmed,
        retainedM2=round(retained, 3),
    )
print(json.dumps(report, ensure_ascii=False, indent=2))
if args.write and sites != json.loads(original):
    with NamedTemporaryFile(dir=path.parent, delete=False) as output:
        output.write((json.dumps(sites, ensure_ascii=False, indent=2) + "\n").encode())
        temp = Path(output.name)
    if path.read_bytes() != original:
        temp.unlink()
        raise SystemExit("站点表已更新，请用最新表重跑。")
    temp.chmod(path.stat().st_mode & 0o777)
    temp.replace(path)
