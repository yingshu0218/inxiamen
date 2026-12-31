# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Bake near/mid/far footprint blocks plus collision records from normal city volumes."""

import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path

from shapely import STRtree, difference
from shapely.geometry import Polygon, box

from residential_alleys import alley_index, load_villages

ROOT = Path(__file__).resolve().parents[1]
CELL = 1080
LEVELS = {"near": 0, "mid": .62, "far": 2.35}
OCCUPANCY_STEP = 12
PUBLIC_URL = "/geo/city-blocks/"


def dump(value):
    return json.dumps(value,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()


def rings_polygon(rings):
    return Polygon(rings[0],rings[1:])


def encode_rings(poly):
    return [[[round(x,2),round(z,2)] for x,z in ring.coords[:-1]]
            for ring in [poly.exterior,*poly.interiors]]


def occupancy_rows(supply):
    grid = defaultdict(dict)
    for item in supply:
        for record in item["collisions"]:
            poly = rings_polygon(record["rings"])
            if poly.is_empty:
                continue
            west,north,east,south=poly.bounds
            ceiling=math.ceil(record["height"])
            for z in range(math.floor(north/OCCUPANCY_STEP),math.ceil(south/OCCUPANCY_STEP)):
                row=grid[z]
                for x in range(math.floor(west/OCCUPANCY_STEP),math.ceil(east/OCCUPANCY_STEP)):
                    if ceiling>row.get(x,0) and poly.intersects(box(
                        x*OCCUPANCY_STEP,z*OCCUPANCY_STEP,(x+1)*OCCUPANCY_STEP,(z+1)*OCCUPANCY_STEP
                    )):
                        row[x]=ceiling
    result=[]
    for z,row in sorted(grid.items()):
        runs=[]
        for x,height in sorted(row.items()):
            if runs and runs[-1][1]==x and runs[-1][2]==height:
                runs[-1][1]+=1
            else:
                runs.append([x,x+1,height])
        if runs:
            result.append([z,runs])
    return result


def bake(args):
    source = json.loads(args.source.read_text())
    if source.get("version") != 1 or not source.get("bodies"):
        raise ValueError("Expected the city-block-source export from check-island-footprints")
    groups = defaultdict(list)
    supply = source["bodies"]
    footprints = [rings_polygon(item["volume"]["rings"]) for item in supply]
    safe_footprints = [p if p.is_valid else p.buffer(0) for p in footprints]
    tree = STRtree(safe_footprints)
    water = []
    for body in json.loads((ROOT/"public/geo/inland-water.json").read_text())["water"]:
        outer,*holes = [list(zip(r[::2],r[1::2])) for r in body["rings"]]
        water.append(Polygon(outer,holes).buffer(0))
    water_tree = STRtree(water)
    args.output.mkdir(parents=True,exist_ok=True)
    source_hash = hashlib.sha256(args.source.read_bytes()).hexdigest()
    # A changed alley width can invalidate a distant neighbour even with
    # identical source volumes. Include the clearances in the asset key.
    alleys = alley_index(load_villages())
    digest = hashlib.sha256(source_hash.encode() + Path(__file__).read_bytes())
    for corridor in alleys.geometries:
        digest.update(corridor.wkb)
    revision = digest.hexdigest()[:12]
    urls = args.output/"cells"
    urls.mkdir(exist_ok=True)
    for i,record in enumerate(supply):
        v=record["volume"]
        gx,gz=math.floor(v["x"]/CELL),math.floor(v["z"]/CELL)
        groups[gx,gz].append(i)
    totals = {level:Counter(records=0,bytes=0,vertices=0) for level in [*LEVELS,"collision"]}
    error = {level:{"largestHausdorffM":0,"largestAreaChangeRatio":0,"areaDeltaM2":0,
                    "simplifiedBodies":0} for level in LEVELS}
    accepted = {level:{} for level in LEVELS}

    def simplify(i,level,tolerance):
        p=footprints[i]
        volume=supply[i]["volume"]
        if (not tolerance or volume.get("approachSurvey") or volume.get("ordinarySurvey")
            or volume.get("verifiedLaneTrim") or not p.is_valid
            or p.area<16 or p.interiors or len(p.exterior.coords)<=5):
            return None
        q=p.simplify(min(tolerance,math.sqrt(p.area)*.1),preserve_topology=True)
        if q.geom_type!="Polygon" or q.area<=0 or len(q.interiors)!=len(p.interiors):
            return None
        vertices=lambda x:len(x.exterior.coords)+sum(len(r.coords) for r in x.interiors)
        if vertices(q)>=vertices(p):
            return None
        q=rings_polygon(encode_rings(q))
        if not q.is_valid or abs(q.area/p.area-1)>.12 or p.hausdorff_distance(q)>tolerance+.02:
            return None
        # A simplified wall can cut across a bend without touching a house.
        if alleys.query(q, predicate="intersects").size:
            return None
        outward=difference(q,p,grid_size=.01)
        # Retain mapped lane and neighbour separation. Do not add contact with
        # waterways or other building bodies even at the far tier.
        if outward.area>.02 and (
            any(j!=i and outward.intersection(safe_footprints[j]).area>.06
                for j in tree.query(outward,predicate="intersects")) or
            any(outward.intersection(water[j]).area>.06 for j in water_tree.query(outward,predicate="intersects"))
        ):
            return None
        for j in tree.query(q.buffer(tolerance+.02)):
            if i == j:
                continue
            # Compare against each neighbour as it will be drawn, including
            # unmodified walls. Even a very small new intersection can seal
            # a mapped corner. Allow the existing area tolerance only where
            # the source footprints already overlap (e.g. tower and podium).
            neighbour = accepted[level].get(j, safe_footprints[j])
            if not q.intersects(neighbour):
                continue
            after = q.intersection(neighbour).area
            if after > 1e-7:
                before = p.intersection(safe_footprints[j]).area
                if before <= 1e-7 or after > before + .06:
                    return None
        accepted[level][i] = q
        return q

    assets = []
    for (gx,gz),indices in sorted(groups.items()):
        ident=f"{gx}_{gz}"
        extents=[safe_footprints[i].bounds for i in indices if not safe_footprints[i].is_empty]
        bounds=[min(v[0] for v in extents),min(v[1] for v in extents),
                max(v[2] for v in extents),max(v[3] for v in extents)]
        top=max(supply[i]["volume"]["ground"][1]+supply[i]["volume"]["height"] for i in indices)
        entry=dict(id=ident,grid=[gx,gz],bounds=[round(v,3) for v in bounds],
                   maxY=round(top,2),bodies=len(indices))
        for level,tolerance in LEVELS.items():
            rows=[]
            for i in indices:
                source_volume=supply[i]["volume"]
                if level=="near":
                    row={k:v for k,v in source_volume.items() if k!="ground"}
                else:
                    row={k:source_volume[k] for k in ("x","z","height","base","roofTone","use","rings","ground","roof","datum") if k in source_volume}
                    if level=="mid" and "facade" in source_volume:
                        row["facade"]=source_volume["facade"]
                    # Tower silhouettes include a recessed terrace and lift core.
                    # Keep those on the shared mid-distance geometry as well.
                    if level=="mid" and source_volume.get("roof") and source_volume.get("terrace") and source_volume.get("roofCore"):
                        row.update(terrace=source_volume["terrace"], roofCore=source_volume["roofCore"])
                    if source_volume.get("residentialFinish",{}).get("roofs"):
                        row["residentialFinish"]={"roofs":source_volume["residentialFinish"]["roofs"]}
                    if source_volume.get("lot"):
                        row["lot"]=True
                    row["ground"]=[round(h,2) for h in row["ground"]]
                    row["x"],row["z"]=round(row["x"],6),round(row["z"],6)
                    row["height"]=round(row["height"],2)
                    simplified=simplify(i,level,tolerance)
                    if simplified is not None:
                        p=footprints[i]
                        row["rings"]=encode_rings(simplified)
                        stat=error[level]
                        stat["largestHausdorffM"]=max(stat["largestHausdorffM"],p.hausdorff_distance(simplified))
                        stat["largestAreaChangeRatio"]=max(stat["largestAreaChangeRatio"],abs(simplified.area/p.area-1))
                        stat["areaDeltaM2"]+=simplified.area-p.area
                        stat["simplifiedBodies"]+=1
                rows.append(row)
            entry[level]=write_asset(urls,revision,ident,level,rows)
            totals[level].update(records=len(rows),bytes=entry[level]["bytes"],vertices=sum(
                sum(len(ring) for ring in v["rings"]) for v in rows))
        collision=[{"rings":shape["rings"],"height":round(shape["height"],2)}
                   for i in indices for shape in supply[i]["collisions"]]
        entry["collision"]=write_asset(urls,revision,ident,"collision",collision)
        totals["collision"].update(records=len(collision),bytes=entry["collision"]["bytes"],vertices=sum(
            sum(len(ring) for ring in v["rings"]) for v in collision))
        assets.append(entry)
    occupancy=write_asset(urls,revision,"roof-grid","occupancy",occupancy_rows(supply))
    occupancy["stepM"]=OCCUPANCY_STEP
    manifest={"version":1,"revision":revision,"sourceSHA256":source_hash,"cellMeters":CELL,"tiles":assets,
              "occupancy":occupancy,
              "totals":totals,"errors":error}
    path=args.output/"manifest.json"
    path.with_suffix(".pending").write_bytes(dump(manifest)+b"\n")
    path.with_suffix(".pending").replace(path)
    print(json.dumps({"tiles":len(assets),"revision":revision,"totals":totals,
                      "occupancy":occupancy,"errors":error},indent=2))


def write_asset(directory,revision,ident,level,rows):
    name=f"{revision}-{ident}-{level}.json.gz"
    data=gzip.compress(dump({"version":1,"id":ident,"level":level,"records":rows}),mtime=0,compresslevel=6)
    (directory/name).write_bytes(data)
    return {"url":PUBLIC_URL+"cells/"+name,"bytes":len(data),"records":len(rows)}


cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument("source",type=Path)
cli.add_argument("--output",type=Path,default=ROOT/"public/geo/city-blocks")
if __name__=="__main__":
    bake(cli.parse_args())
