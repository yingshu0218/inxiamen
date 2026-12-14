# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "rasterio", "pillow", "pyproj"]
# ///
"""Match the actual ordinary-city mesh to OSM homes and reviewed residential groups."""

import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import runpy
from functools import cache

from shapely import STRtree, difference, get_parts, intersection, prepare, set_precision, union_all
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
RESIDENTIAL = {"apartments", "residential", "house", "detached", "terrace", "semidetached_house", "dormitory"}
read = lambda path: json.loads(path.read_text())


def parts(geom):
    if geom.geom_type == "Polygon" and geom.area >= 12:
        return [geom]
    return [p for p in get_parts(geom) if p.geom_type == "Polygon" and p.area >= 12]


def encode(poly):
    return [[[round(x, 2), round(z, 2)] for x,z in ring.coords[:-1]]
            for ring in [poly.exterior, *poly.interiors]]


def aspect(poly):
    ring = list(poly.minimum_rotated_rectangle.exterior.coords)
    return sorted(math.dist(a, b) for a,b in zip(ring,ring[1:]))[::2]


def is_mapped_home(tags):
    return (tags.get("building") in RESIDENTIAL and "building:part" not in tags
            and "building:min_level" not in tags and "min_height" not in tags
            and "construction" not in tags and "demolished:building" not in tags)


def as_number(value):
    try:
        return float(value.strip().removesuffix(" m"))
    except (AttributeError, ValueError):
        return None


def bake(args):
    rows = read(args.before)
    sites = read(ROOT / "src/residential/island-profile-sources.json")
    base = runpy.run_path(str(ROOT / "tools/prepare-island-footprints.py"))
    protected_names = {"金源花园"}
    files = sorted({p.resolve() for root in args.maps for p in root.glob("*.osm")})
    if not files:
        raise ValueError("No OSM input")
    _, _, _, road_shapes, _, features = base["osm_sources"](
        files, {"w"+site["way"] for site in sites}, is_mapped_home)
    island = Polygon(read(ROOT / "public/geo/islands.json")["xiamen"]).buffer(0)
    prepare(island)
    known = read(ROOT / "public/geo/residential-blocks.json")["blocks"]
    protected_parcels = [Polygon(p["ring"], p.get("holes", [])).buffer(0)
                         for p in known if p.get("kind") == "pilot" or p.get("name") in protected_names]
    protected_tree = STRtree(protected_parcels)
    eligible = [not (b.get("authored") or b.get("reviewedDistrict") or b.get("base") or
                     b.get("use") not in {0, 1, None}) for b in rows]
    geom = [Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in rows]
    tree, road_tree = STRtree(geom), STRtree(road_shapes)
    authored = [Polygon(row["rings"][0],row["rings"][1:]).buffer(0)
                for row in read(args.authored) if row["height"] >= row["terrain"]+2.4]
    authored_index = STRtree(authored)
    actions, ownership_audit, blocked_sources = {}, Counter(), []
    assigned = {}

    def road_contact(poly):
        roads = road_tree.query(poly,predicate="intersects")
        return intersection(union_all([road_shapes[i] for i in roads]),poly,grid_size=.02).area

    @cache
    def eligible_body(i):
        return (eligible[i] and island.covers(geom[i])
                and not any(geom[i].intersection(protected_parcels[j]).area > 1
                            for j in protected_tree.query(geom[i])))

    def action(i):
        return actions.setdefault(i, {"rings":rows[i]["rings"]})

    def protect_authored(proposed, original):
        protected = union_all([authored[j] for j in authored_index.query(proposed,predicate="intersects")])
        if proposed.intersection(protected).area <= .02:
            return parts(proposed)
        kept = parts(difference(proposed,protected,grid_size=.02))
        retained = union_all(kept)
        if retained.area < .8*proposed.area or retained.intersection(original).area < .8*original.area:
            ownership_audit["fallbacks"] += 1
            return []
        ownership_audit["clipped"] += 1
        return kept

    # Reconcile an ordinary footprint only where one whole mapped residential roof
    # identifies it. Adjacent or stacked parts that lack a one-to-one match remain separate.
    matches = []
    for ref, obj in features.items():
        if not is_mapped_home(obj["tags"]) or len(obj["parts"]) != 1:
            continue
        mapped = obj["parts"][0]
        if mapped.area < 25 or not island.covers(mapped):
            continue
        overlap = []
        for i in tree.query(mapped,predicate="intersects"):
            if not eligible_body(i):
                continue
            shared = geom[i].intersection(mapped).area
            iou = shared/(geom[i].area+mapped.area-shared)
            if iou >= .65:
                overlap.append((iou,int(i)))
        if overlap:
            matches.append((max(v[0] for v in overlap),ref,mapped,sorted(overlap,reverse=True)))
    for _, ref, mapped, overlap in sorted(matches,key=lambda pair:(-pair[0],pair[1])):
        iou, idx = overlap[0]
        if idx in assigned or idx in actions and actions[idx].get("retire"):
            continue
        if (len(overlap)>1 and abs(iou-overlap[1][0])<.015
                and geom[idx].intersection(geom[overlap[1][1]]).area < .9*min(geom[idx].area,geom[overlap[1][1]].area)):
            continue
        assigned[idx] = ref
        tags = features[ref]["tags"]
        h = as_number(tags.get("height"))
        levels = as_number(tags.get("building:levels"))
        levels = int(levels) if levels and levels.is_integer() and 1 <= levels <= 100 else None
        height = round(h,1) if h and 2<=h<=340 else round(levels*3.05,1) if levels else None
        kind = "existing"
        if height is not None:
            kind = "mapped-height" if h and 2<=h<=340 else "mapped-levels"
        effective = height or rows[idx]["height"]
        short, long = aspect(mapped)
        housing = tags["building"]
        if housing in {"house","detached","semidetached_house","terrace"}:
            profile = "low" if effective<=16 else "walkup"
        elif effective>=42 and long<2.45*short:
            profile = "tower"
        elif long>=2.25*short and (long>=28 or effective>=21):
            profile = "slab"
        else:
            profile = "walkup" if effective>=12 else "low"
        result = action(idx)
        result["profile"] = {"type":profile,"floorCount":levels,"heightEvidence":kind,"source":ref}
        if height is not None:
            # Keep an existing surveyed height over a storey-to-metres conversion.
            if kind=="mapped-levels" and rows[idx].get("mappedHeight"):
                result["profile"]["heightEvidence"] = "existing"
            else:
                result["height"] = height
        duplicates = set()
        for score, other in overlap[1:]:
            if (score>=.83 and iou>=.83 and other not in assigned and other not in actions
                    and geom[other].intersection(geom[idx]).area>=.9*geom[other].area):
                action(other)["retire"] = True
                action(other)["source"] = ref
                duplicates.add(other)
        if .76 <= iou < .985 and geom[idx].hausdorff_distance(mapped) <= 5 and len(rows[idx]["rings"]) <= len(mapped.interiors)+1:
            mapped = set_precision(mapped,.1)
            if mapped.geom_type=="Polygon" and not mapped.is_empty and island.covers(mapped):
                added = difference(mapped,geom[idx],grid_size=.02)
                if (mapped.symmetric_difference(geom[idx]).area >= 1 and road_contact(added)<.1 and
                    not any(j!=idx and j not in duplicates and not rows[j].get("base")
                            and intersection(added,geom[j],grid_size=.02).area>.05
                            for j in tree.query(added,predicate="intersects"))):
                    kept = protect_authored(mapped,geom[idx])
                    if kept:
                        result["replacement"] = [encode(p) for p in kept]
                    else:
                        # A newer dedicated scene owns the mapped building. Leave
                        # the surviving original geometry and height as loaded.
                        del actions[idx]
                        blocked_sources.append(ref)

    for site in sites:
        source = features["w"+site["way"]]
        parcel = union_all(source["parts"])
        active = {int(i) for i in tree.query(parcel,predicate="intersects")
                  if eligible_body(i) and geom[i].intersection(parcel).area >= .87*geom[i].area}
        anchors = defaultdict(list)
        for i in active:
            anchors[tuple(rows[i]["rings"][0][0])].append(i)
        for estimate in site.get("estimates",[]):
            found = anchors[tuple(estimate["anchor"])]
            if len(found)!=1:
                raise ValueError((site["name"],estimate["anchor"],found))
            i = found[0]
            result = action(i)
            result["sample"] = site["id"]
            if rows[i].get("mappedHeight") or result.get("profile",{}).get("floorCount") or result.get("height"):
                continue
            type_name = estimate["type"]
            low, high = estimate["range"]
            floor = (low + high)//2
            result.update(height=round(floor*(3.05 if type_name=="tower" else 2.95),1),
                          profile={"type":type_name,"floorCount":None,"floorRange":[low,high],
                                   "heightEvidence":"parcel-estimate","source":site["id"]})
        for i in active:
            if rows[i].get("mappedHeight") or actions.get(i,{}).get("height") or actions.get(i,{}).get("retire"):
                continue
            short,long = aspect(geom[i])
            slab = site.get("parallelSlabs")
            village = site.get("village")
            if slab and 300<=geom[i].area<=1400 and short<=slab["maximumDepth"] and long>=slab["minimumLength"] and long/short>=1.65:
                low, high = slab["floorRange"]
                type_name = "slab"
            elif village and rows[i].get("use")==1 and 50<=geom[i].area<=430:
                low, high = village["floorRange"]
                type_name = "walkup"
            else:
                continue
            # Clamp existing estimates to a locally supported range. Keep real
            # height differences within the band rather than flattening the group.
            step = 2.95
            current = rows[i]["height"]
            height = round(max(low*step,min(high*step,current)),1)
            result = action(i)
            result.update(sample=site["id"],height=height,
                          profile={"type":type_name,"floorCount":None,"floorRange":[low,high],
                                   "heightEvidence":"parcel-estimate","source":site["id"]})

        if not site.get("lanes"):
            continue
        lanes = union_all([LineString(r["line"]).buffer(r["halfWidth"],cap_style="flat")
                           for r in site["lanes"]]).intersection(parcel)
        for anchor in site["trimAnchors"]:
            i = anchors[tuple(anchor)][0]
            keep = parts(set_precision(geom[i].difference(lanes),.02))
            before_area = geom[i].intersection(lanes).area
            if before_area < .05:
                continue
            if not keep or sum(p.area for p in keep) < .7*geom[i].area:
                raise ValueError((site["name"],anchor,"Excessive cut"))
            keep = protect_authored(union_all(keep),geom[i])
            if not keep:
                raise ValueError((site["name"],anchor,"Dedicated asset overlaps reviewed alley"))
            result = action(i)
            result.update(sample=site["id"],replacement=[encode(p) for p in keep],
                          clearedLaneM2=round(geom[i].intersection(lanes).area,2))

    def sector(i):
        p=geom[i].representative_point()
        return f"{math.floor(p.x/2000)*2},{math.floor(p.y/2000)*2}"

    payload = []
    stats = defaultdict(Counter)
    grid = defaultdict(Counter)
    for i, result in sorted(actions.items()):
        if len(result)==1:
            continue
        group = stats[result.get("sample","wider-island")]
        location = grid[sector(i)]
        change = ("retired" if result.get("retire") else "shape" if result.get("replacement")
                  else "height" if abs(result.get("height",rows[i]["height"])-rows[i]["height"])>=.05 else "profileOnly")
        for counter in (group,location):
            counter[change]+=1
            if result.get("profile"):
                counter[result["profile"]["heightEvidence"]]+=1
                if result["profile"]["floorCount"]:
                    counter["sourceFloorCount"]+=1
        payload.append(result)
    print(json.dumps({"samples":stats,"grid2km":grid,"count":len(payload),
                      "dedicatedFootprintProtection":dict(ownership_audit,blockedSources=blocked_sources)},
                     ensure_ascii=False,indent=2))
    if args.write:
        out = ROOT / "src/residential/island-profiles.json"
        out.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"))+"\n")


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--maps", type=Path, nargs="+", required=True)
parser.add_argument("--before", type=Path, required=True)
parser.add_argument("--authored", type=Path, required=True)
parser.add_argument("--write", action="store_true")
if __name__ == "__main__":
    bake(parser.parse_args())
