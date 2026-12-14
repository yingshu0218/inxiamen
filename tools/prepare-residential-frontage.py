# /// script
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Bake mapped residential exterior surfaces from OSM windows and dated photo traces."""
import argparse
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from math import floor
from pathlib import Path
import xml.etree.ElementTree as ET

from shapely import STRtree, union_all
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
read = lambda file: json.loads(file.read_bytes())

def parts(shape, kind):
    if shape.is_empty:
        return
    if shape.geom_type == kind:
        yield shape
    elif hasattr(shape, 'geoms'):
        for child in shape.geoms:
            yield from parts(child, kind)

def clip_out(shape, tree):
    hits = tree.query(shape, predicate='intersects')
    return shape.difference(union_all(tree.geometries[hits])) if len(hits) else shape

def osm(files):
    nodes, ways = {}, {}
    for path in sorted(files):
        for item in ET.parse(path).getroot():
            target = nodes if item.tag == 'node' else ways if item.tag == 'way' else None
            if target is None:
                continue
            ident = int(item.get('id')); version = int(item.get('version'))
            stamp = item.get('timestamp', '')
            if stamp >= '2026-12-02T16:00:00Z' or (ident in target and target[ident][0] >= version):
                continue
            tags = {t.get('k'): t.get('v') for t in item.findall('tag')}
            if item.tag == 'node':
                coords = ((float(item.get('lon'))-118.125)*101220, (24.48-float(item.get('lat')))*111100)
            else:
                coords = [int(n.get('ref')) for n in item.findall('nd')]
            target[ident] = (version, stamp, tags, coords)
    return nodes, ways

def bake(args):
    files = list(args.maps.glob('*.osm')); nodes, ways = osm(files)
    isle = Polygon(read(ROOT/'public/geo/islands.json')['xiamen']).buffer(0)
    parcels, candidates, blocked, crossings = [], [], [], []
    gated = [(nid,Point(p)) for nid,(_,_,tags,p) in nodes.items() if tags.get('barrier') in ('gate','lift_gate','swing_gate')]
    gate_tree = STRtree([p.buffer(2.8) for _,p in gated]); traces = read(ROOT/'tools/data/residential-frontage/photo-traces.json')
    photo_parcels = {s['way'] for s in traces.values()}
    for wid,(version,stamp,tags,refs) in ways.items():
        if len(refs)<2 or any(i not in nodes for i in refs):continue
        pts=[nodes[i][3] for i in refs]; line=LineString(pts)
        if not isle.intersects(line) or tags.get('layer','0')!='0' or tags.get('bridge','no')!='no' or tags.get('tunnel','no')!='no':continue
        poly = Polygon(pts).buffer(0) if refs[0]==refs[-1] and len(pts)>3 else None
        if poly is not None and tags.get('landuse')=='residential' and not any(k in tags.get('name','') for k in ('金源花园','湖滨四里','建设','施工')):
            parcels.append((wid,tags.get('name') or ('育秀里' if wid==1584882402 else ''),poly))
        if poly is not None and (tags.get('landuse') in ('construction','railway') or tags.get('leisure') in ('park','pitch') or tags.get('amenity') in ('school','kindergarten','university','hospital') or tags.get('natural')=='water'):
            blocked.append(poly)
        hw=tags.get('highway'); kind=tags.get('barrier'); surface=tags.get('surface','')
        if hw:crossings.append(line.buffer(2.2 if hw in ('service','residential') else 1.15))
        if wid==148660170:  # Both gates are mapped; the south stretch is also photo-reviewed.
            line=line.intersection(Point(-1428.862,-1073.459).buffer(32))
        if wid==148660172:
            approach=line.intersection(Point(-1428.862,-1073.459).buffer(18))
            candidates.append((wid,version,stamp,'forecourt',approach.buffer(2,cap_style='flat'),0))
        if kind in ('wall','hedge','fence'):
            candidates.append((wid,version,stamp,kind,line,0))
        elif hw in ('footway','path','pedestrian') and not tags.get('footway') and tags.get('access')!='no':
            walk='stone' if surface=='paving_stones' else 'concrete' if surface=='concrete' else 'walk'
            if surface in ('dirt','earth','ground','unpaved','gravel','grass'):walk='earth'
            try: width=float(tags.get('width',1.6))
            except ValueError: width=1.6
            width=max(.8,min(6,width))
            candidates.append((wid,version,stamp,walk,poly if tags.get('area')=='yes' and poly is not None else line.buffer(width/2,cap_style='flat'),0))
        elif poly is not None and tags.get('amenity')=='parking' and tags.get('parking')=='surface' and not tags.get('building'):
            candidates.append((wid,version,stamp,'parking',poly,0))
        elif poly is not None and (tags.get('landuse')=='grass' or tags.get('landcover')=='grass' or tags.get('leisure')=='garden'):
            candidates.append((wid,version,stamp,'planting' if tags.get('leisure')=='garden' else 'lawn',poly,0))
    # Use residential land use solely to constrain mapped features. Keep the two image control parcels if a window is absent.
    existing={p[0] for p in parcels}; photos=read(ROOT/'tools/data/residential-frontage/photo-parcels.json')
    for site in traces.values():
        if site['way'] not in existing:parcels.append((site['way'],site['name'],Polygon(photos[str(site['way'])])))
    ptree=STRtree([p[2] for p in parcels]); cross_tree=STRtree(crossings)
    mani=read(args.geo/'city-blocks/manifest.json'); grids={tuple(t['grid']):t['id'] for t in mani['tiles']}
    for tile in mani['tiles']:
        rows=json.loads(gzip.decompress((args.geo.parent/tile['collision']['url'].lstrip('/')).read_bytes()))['records']
        for r in rows:
            blocked.append(Polygon(r['rings'][0],r['rings'][1:]).buffer(.18))
    ground=read(args.ground)
    for site in ground['sports']:
        blocked.extend(Polygon(ring).buffer(.08) for ring in site['rings'] if len(ring)>=3)
    for r in read(args.authored):
        if r['height']-r['terrain']>1.5:blocked.append(Polygon(r['rings'][0],r['rings'][1:]).buffer(.18))
    roads=[]
    for r in read(ROOT/'src/mapped-street-sidewalks.json'):
        a=r['record'][3:]; roads.append(LineString(list(zip(a[::2],a[1::2]))).buffer(1.05))
    # Account for mapped public carriageways; privately mapped courtyard ways remain gated off from traffic.
    fronts=read(ROOT/'src/street-frontage-survey.json')['frontages']
    road_ways=read(ROOT/'src/island-road-survey.json')['ways']+read(ROOT/'src/neighborhood-road-survey.json')['ways']
    for way in road_ways:
        if way['layer']!=0 or way['flags']&3:continue
        center=LineString(way['points']); roads.append(center.buffer(way['width']/2,cap_style='flat'))
        for f in fronts:
            if f['way']!=way['id']:continue
            ends=sorted(center.project(Point(f[k])) for k in ('from','to')); segment=substring(center,*ends)
            roads.append(segment.buffer(way['width']/2+.18+sum(w for _,w in f['bands']),cap_style='flat'))
    street=args.geo/'street-stream'
    sm=read(street/'manifest.json')
    widths=[1.6,3.6,5.4,7.7,10.5,13.6,18]
    for file in [sm['core'],*[t['file'] for t in sm['tiles']]]:
        for kind,flags,layer,*xz in json.loads(gzip.decompress((street/file).read_bytes())):
            if layer or flags&3 or not -1<=kind<=5 or len(xz)<4:continue
            roads.append(LineString(list(zip(xz[::2],xz[1::2]))).buffer(widths[kind+1]/2,cap_style='flat'))
    windows=union_all([box(*entry['window']) for entry in ground['pavement']])
    window_tree=STRtree([windows])
    blocked.extend(clip_out(road,window_tree) for road in roads)
    for entry in ground['pavement']:
        window=box(*entry['window'])
        blocked.append(union_all([Polygon(t) for t in entry['triangles'] if Polygon(t).area>.000001]).intersection(window))
    masks=STRtree(blocked); cells=defaultdict(list); meta=[]; occupied=[]; stored=set()
    def add(ident,kind,geom,parcel,stamp,version):
        wall=kind in ('wall','hedge','fence'); geom=clip_out(geom,masks)
        if wall:geom=clip_out(clip_out(geom,gate_tree),cross_tree)
        elif occupied:geom=clip_out(geom,STRtree(occupied))
        for p in parts(geom,'LineString' if wall else 'Polygon'):
            if (p.length<1.6 if wall else p.area<(.015 if ident==148660172 else 1.5)):continue
            if kind=='walk' and isinstance(ident,int) and p.buffer(-.28).is_empty:
                continue  # OSM fractions of a metre alongside an already rendered way.
            signature=p.normalize().wkb
            if signature in stored:continue
            stored.add(signature)
            if not wall:occupied.append(p)
            west,north,east,south=p.bounds
            for i in range(floor(west/1080),floor(east/1080)+1):
                for j in range(floor(north/1080),floor(south/1080)+1):
                    if (i,j) not in grids:continue
                    for piece in parts(p.intersection(box(i*1080,j*1080,(i+1)*1080,(j+1)*1080)),'LineString' if wall else 'Polygon'):
                        if piece.length<.2 or (not wall and piece.area<(.015 if ident==148660172 else .15)):continue
                        rings=[piece.coords] if wall else [piece.exterior.coords,*[hole.coords for hole in piece.interiors]]
                        precision=6 if ident==148660172 else 2
                        coords=[[[round(x,precision),round(z,precision)] for x,z in (r if wall else list(r)[:-1])] for r in rings]
                        cells[grids[(i,j)]].append([kind,coords]);meta.append(dict(source=ident,parcel=parcel[0],name=parcel[1],kind=kind,tile=grids[(i,j)],version=version,date=stamp,measure=round(piece.length if wall else piece.area,2)))
    for site in traces.values():
        parcel=next(p for p in parcels if p[0]==site['way'])
        for f in site['features']:
            pts=f['points']; g=LineString(pts).buffer(f['width']/2,cap_style='flat') if f['width'] else Polygon(pts)
            add(f"photo-{site['way']}-{f['id']}",f['kind'],g,parcel,site['originalCapture'],None)
    for wid,v,s,k,g,_ in sorted(candidates,key=lambda x:(x[3] in ('planting','lawn'),x[0])):
        for ix in ptree.query(g,predicate='intersects'):
            parcel=parcels[ix]; cort=parcel[2]; wall=k in ('wall','hedge','fence')
            if not wall and not cort.covers(g.representative_point()):continue
            # The surveyed gate node is on the physical service way. A land-use
            # outline is not a surveyed gate threshold; use the actual road end.
            if wid==148660172 and parcel[0]==1584882402:
                add(wid,k,g,parcel,s,v)
            else:
                add(wid,k,g.intersection(cort.buffer(.4) if wall else cort),parcel,s,v)
    args.output.mkdir(parents=True,exist_ok=True); mapping={}
    for key,rows in sorted(cells.items()):
        payload=json.dumps(rows,separators=(',',':')).encode(); name=f'{key}-{sha256(payload).hexdigest()[:10]}.json'; mapping[key]=name;(args.output/name).write_bytes(payload)
    (ROOT/'src/residential-frontage-index.json').write_text(json.dumps(mapping,indent=2)+'\n')
    args.audit.write_text(json.dumps(dict(files=[{'file':p.name,'sha256':sha256(p.read_bytes()).hexdigest()} for p in sorted(files)],mappedParcels=len(parcels),features=meta),ensure_ascii=False,indent=2)+'\n')
    print(len(mapping),len(meta),len({x['parcel'] for x in meta}),Counter(x['kind'] for x in meta))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('maps','geo','authored','ground','audit'):parser.add_argument('--'+key,type=Path,required=True)
    parser.add_argument('--output',type=Path,default=ROOT/'public/geo/residential-frontage');bake(parser.parse_args())
