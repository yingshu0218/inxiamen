# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.0,<3"]
# ///
"""Check courtyard ownership against the normal city mesh builder and the saved baseline."""
import json
import subprocess
from itertools import combinations
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
REVIEW = ROOT / "tools/data/residential-courts"
NODE = """
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Group, MeshBasicMaterial} from 'three';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,watch:null}});
try {
  const load=name=>vite.ssrLoadModule('/src/'+name+'.js');
  const {buildCity}=await load('city-layout'), {ObstacleIndex}=await load('scenery-mesh');
  const {elevationField,reliefCoverage}=await load('geography'), {airportFrame}=await load('airport-layout');
  const {runway,tourStops}=await load('route');
  const json=name=>JSON.parse(fs.readFileSync('public/geo/'+name));
  const bin=name=>{const b=fs.readFileSync('public/geo/'+name);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
  const {deduplicateResidentialFootprints}=await load('residential-courts');
  const ring=[[3,3],[8,3],[8,9],[3,9]], hole=[[4,4],[6,4],[6,6],[4,6]];
  const home={rings:[ring],base:0,use:1,height:30,heightSource:1};
  const mapped={...home,rings:[ring.slice(1).concat([ring[0]]).reverse()],height:42,heightSource:2};
  const courtyard={...home,rings:[ring,hole]}, elevated={...home,base:12};
  assert.deepEqual(deduplicateResidentialFootprints([home,courtyard,elevated,mapped],
    [[0,0],[12,0],[12,12],[0,12]]),[courtyard,elevated,mapped]);
  const relief=json('xiamen-relief.json'),inside=reliefCoverage(relief);
  const fine=elevationField(relief,new Int16Array(bin(relief.file)),relief.metresPerUnit);
  const coarse=elevationField(json('manifest.json'),new Int16Array(bin('terrain.bin')));
  const geo={islands:json('islands.json'),heightAt:(x,z)=>inside(x,z)?fine(x,z):coarse(x,z)};
  const scene=new Group(), index=new ObstacleIndex();
  await buildCity(scene,geo,airportFrame(runway),new MeshBasicMaterial(),index,
    bin('city-layout.bin'),undefined,json('residential-blocks.json').blocks);
  const {buildCommercialSites}=await load('landmark-commercial');
  const {MeshBatch,LampBatch}=await load('scenery-mesh');
  const commercial=new ObstacleIndex();
  buildCommercialSites(new MeshBatch(),geo,new LampBatch(),commercial,[],[]);
  const commercialRows=[...new Set([...commercial.cells.values()].flat())];
  const rows=[...new Set([...index.cells.values()].flat())];
  const inWindow=({bounds:[w,e,n,s]})=>(w< -2890 && e> -3620 && n< -1050 && s> -1370) ||
    (w<435 && e>275 && n<365 && s>190) || (w< -1915 && e> -1980 && n<295 && s>260) ||
    (w< -4800 && e> -4870 && n< -88 && s> -195);
  const views=tourStops.filter(view=>['fuda-court','rose-court','anhua-court'].includes(view.id))
    .map(({id,view:{x,y,z}})=>({id,clearance:y-Math.max(index.heightAt(x,z),geo.heightAt(x,z))}));
  console.log(JSON.stringify({rows:rows.filter(inWindow),commercial:commercialRows.filter(inWindow),views,batches:scene.children.length,obstacles:rows.length}));
} finally { await vite.close(); }
"""

def polygon(rings):
    return Polygon(rings[0], rings[1:])


def overlaps(bodies):
    return [p.intersection(q).area for p, q in combinations(bodies, 2)
            if p.intersection(q).area > .05]


def inspect():
    run = subprocess.run(["node", "--input-type=module"], cwd=ROOT, input=NODE,
                         capture_output=True, check=True, text=True)
    result = json.loads(run.stdout)
    survey = json.loads((ROOT / "src/residential-courts.json").read_text())
    before = json.loads((REVIEW / "before.json").read_text())
    rows = [(polygon([r["points"], *r["holes"]]), r["height"]) for r in result["rows"]]
    reports = {}
    roads = json.loads((ROOT / "public/geo/urban-streets.json").read_text())["roads"]
    for site in survey["sites"]:
        name = site["id"]
        parcel = Polygon(site["parcel"])
        after = [p for p, _ in rows if p.intersection(parcel).area > 1]
        bodies = [Polygon(v["ring"]) for v in site["volumes"]]
        heads = [Polygon(h["ring"]) for v in site["volumes"] for h in v["heads"]]
        assert all(p.is_valid for p in bodies + heads)
        assert all(Polygon(v["ring"]).contains(Polygon(h["ring"]))
                   for v in site["volumes"] for h in v["heads"])
        assert not overlaps(bodies) and not overlaps(heads)
        for p in bodies + heads:
            assert sum(q.equals(p) for q, _ in rows) == 1, (name, p.bounds)
        assert all(any(p.equals(q) for q in bodies + heads) for p in after)
        previous = before["sites"][name]
        old_bodies = [polygon(r["rings"]) for r in previous if r["kind"] == "body"]
        old_pairs = overlaps(old_bodies)
        report = dict(beforeBodies=len(old_bodies), afterBodies=len(bodies),
                      oldInferredHeads=len(previous)-len(old_bodies), surveyedRoofVolumes=len(heads),
                      overlappingBodyPairs=[len(old_pairs), 0],
                      overlappingAreaM2=[round(sum(old_pairs), 2), 0])
        # Fixed metre coordinates sampled from the two visible east–west court paths.
        if name == "fuda":
            walks = [[(85,325),(187,315),(260,306),(283,296),(313,276)],
                     [(133,552),(216,535),(271,530),(293,519),(312,495),
                      (319,465),(318,440),(327,431),(350,426),(374,425)]]
            report["walks"] = []
            for walk in walks:
                line = LineString([(-3600+x/3, -1295+z/3) for x,z in walk])
                old, new = unary_union(old_bodies), unary_union(bodies)
                assert old.intersection(line).length > 9 and new.distance(line) > 6
                report["walks"].append(dict(worldXZ=list(line.coords),lengthM=round(line.length,2),
                    blockedMetres=[round(old.intersection(line).length,2),0],
                    afterDistanceToWallM=round(new.distance(line),2)))
        # Local road centreline buffers from the existing street geometry (at-grade only).
        widths = [0.8,1.8,2.7,3.85,5.25,6.8,9]
        for kind,flags,layer,*flat in roads:
            if flags & 3 or layer or len(flat) < 4:
                continue
            line=LineString(zip(flat[::2],flat[1::2]))
            if line.distance(parcel)>40:
                continue
            assert all(line.distance(p)>=widths[kind+1] for p in bodies), (name,kind)
        reports[name] = report

    cut = survey['boundaryCuts'][0]
    original, fitted = Polygon(cut['original']), Polygon(cut['ring'])
    assert sum(p.equals(fitted) for p,_ in rows) == 1 and not any(p.equals(original) for p,_ in rows)
    hotel = Polygon([[-4810,-102.5],[-4816.5,-183],[-4858,-179.5],[-4851.5,-99.5]])
    # Pan Pacific is now an authored hotel. Neither of the two identical
    # ordinary volumes may return, and its replacement must exist exactly once.
    assert not any(p.equals(hotel) for p,_ in rows)
    assert sum(polygon([row["points"], *row["holes"]]).equals(hotel) for row in result["commercial"]) == 1
    assert len(result['views']) == 3 and all(v['clearance']>20 for v in result['views'])
    return dict(sites=reports, siliCutM2=round(original.area-fitted.area,2),
                lakeWestIdenticalGroundBodies=[2,1], entries=result['views'],
                cityBatches=result['batches'])

if __name__ == "__main__":
    print(json.dumps(inspect(), ensure_ascii=False, indent=2))
