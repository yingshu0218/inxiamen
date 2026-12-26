"""Bake the routed surface arterials from OSM 0.6 map XML extracts in the given directory.

Run with Python 3 and Shapely 2. Input coverage is 118.057–118.219 E,
24.422–24.578 N (36 adjoining .027 x .026 degree boxes). Every graph join
is a shared OSM node. MVT layer intersections are solely for render deduplication.
"""
import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

ROOT = Path(__file__).resolve().parents[1]
NAMES = set("""湖滨北路 湖滨南路 湖滨东路 湖滨西路 湖滨中路 湖宾中路 白鹭洲路
莲前西路 莲前东路 嘉禾路 莲岳路 吕岭路 环岛东路 环岛南路 会展路 会展北路 会展南路
云顶中路 云顶南路 云顶北路 前埔南路 前埔北路 仙岳路 成功大道 金尚路 金山路
东渡路 长岸路 湖里大道 枋湖北二路 金湖路 文兴东路 文兴西路 会展南二路 环岛东路辅路 五缘大桥 枋钟路""".split())
NAMES.update("""洪莲路 前埔路 前埔中路 前埔东路 蔡岭路 观日路 枋湖东路""".split())
ALIASES = {'Jiahe Road':'嘉禾路', 'Lüling Road':'吕岭路', 'Hubin East Road':'湖滨东路',
           'Hubin Nan Lu':'湖滨南路', '湖宾中路':'湖滨中路'}
KINDS = {'motorway':5, 'trunk':5, 'primary':4, 'secondary':3, 'tertiary':2}
# The 2025 west-gate opening carries outbound traffic across the Jinshan median.
# The mapped centreline runs the other way. Other unclassified paths still
# require a separate public-road survey before being added.
SURVEYED_LINKS = {1347296156: {'highway':'tertiary_link', 'oneway':'-1', 'lanes':'1'}}
GATE_APPROACH_ENDS = {2310016137,2310016321}
# On the west approach the OSM viaduct tag is intermittent although these
# ways are the continuous main line of the 2011/2015 completed viaduct.
XIANYUE_WEST = {
    472104828,177695008,472104817,472104818,472104830,441793411,
    177694946,472104824,106281057,
}
XIANYUE_RAMPS = {129281183,129281192,474164510,761103015}
# Through lanes confirmed by the 2026 Qianpu–Cailing junction report,
# and the regular (2-in/2-out) operation of the Guanri gate.
CARRIAGEWAYS = {
    152284667: (3,3,21.1),
    1353914881: (3,3,21.1),
    128827113: (2,0,7.7),
    128827138: (2,0,7.7),
    106281042: (2,0,7.7),
    451685092: (2,0,7.7),
    1531155255: (2,0,7.7),
    106280952: (2,0,7.7),
    128840274: (2,0,7.7),
}

def load(directory):
    nodes, ways, restrictions = {}, {}, {}
    for file in sorted(directory.glob('*.osm')):
        tree = ET.parse(file)
        for node in tree.findall('node'):
            nodes[int(node.get('id'))] = (round((float(node.get('lon'))-118.125)*101220, 1),
                                           round((24.48-float(node.get('lat')))*111100, 1))
        for w in tree.findall('way'):
            wid=int(w.get('id'))
            tags = {t.get('k'):t.get('v') for t in w.findall('tag')}
            tags.update(SURVEYED_LINKS.get(wid, {}))
            if tags.get('highway','').removesuffix('_link') in KINDS or wid==1388159487:
                ways[wid] = (tags, [int(n.get('ref')) for n in w.findall('nd')])
        for r in tree.findall('relation'):
            tags = {t.get('k'):t.get('v') for t in r.findall('tag')}
            if tags.get('type') == 'restriction' and r.find("member[@role='via'][@type='node']") is not None:
                members = {m.get('role'):int(m.get('ref')) for m in r.findall('member')}
                if {'via','from','to'} <= members.keys():
                    restrictions[int(r.get('id'))] = [members['via'],members['from'],members['to'],tags.get('restriction','')]
    return nodes, ways, restrictions

def lane_count(value, default):
    return int(value) if value and value.isdecimal() and 0 < int(value) <= 8 else default

def bake(directory):
    nodes, raw, restrictions = load(directory)
    boundary = Polygon(json.loads((ROOT/'public/geo/islands.json').read_text())['xiamen']).buffer(65)
    coast = {r['id'] for r in json.loads((ROOT/'src/coast/survey.json').read_text())['roads']}
    roads, links = {}, {}
    for wid,(t,refs) in raw.items():
        if wid in (127162296,1388159487):
            # Pearl Bay and Tatou: the two surveyed nodes on opposite carriageways.
            roads[wid]=(t,refs[:2])
            continue
        road = t['highway']; name = ALIASES.get(t.get('name'), t.get('name',''))
        if ((wid not in coast and (t.get('tunnel','no') != 'no' or int(t.get('layer',0)) < 0))
            or t.get('access') in ('private','no') or t.get('motor_vehicle') in ('no','private')
            or (wid not in (127162502,127162523) and not all(boundary.covers(Point(nodes[n])) for n in refs))): continue
        # Specialized sea bridges and the unconnected tunnel portals use separate decks.
        if name == '成功大道' and min(nodes[n][1] for n in refs)>700: continue
        if (name in NAMES or wid in (128826876,127162502,127162523)) and not road.endswith('_link'): roads[wid] = (t,refs)
        elif road.endswith('_link') or not name: links[wid] = (t,refs)
    # Include the short links which carry one surveyed arterial into another,
    # including unnamed main-road continuations through divided intersections.
    core = {n for _,refs in roads.values() for n in refs}
    for _ in range(3):
        next_nodes=set()
        for wid,(t,refs) in list(links.items()):
            if not core.intersection(refs): continue
            if not t['highway'].endswith('_link') and LineString([nodes[n] for n in refs]).length>650: continue
            roads[wid]=(t,refs); next_nodes.update(refs); del links[wid]
        core.update(next_nodes)

    counts = Counter(n for _,refs in roads.values() for n in set(refs))
    # Through lanes sometimes lose the parent name where the opposite carriageway
    # crosses the junction. Borrow tagged lane counts only on aligned continuations.
    ends=defaultdict(list)
    for wid,(tags,refs) in roads.items():
        if tags.get('oneway')=='yes' and tags.get('lanes','').isdigit():
            for i,j in ((0,1),(-1,-2)):
                x,z=nodes[refs[i]]; ex,ez=nodes[refs[j]]
                ends[refs[i]].append((ex-x,ez-z,int(tags['lanes'])))
    output=[]; lines=[]; render_meta=[]
    for wid,(t,refs) in sorted(roads.items()):
        k=t['highway']; ramp=k.endswith('_link'); kind=KINDS.get(k.removesuffix('_link'),2)
        name='湖滨北路' if wid==128826876 else '仙岳路' if wid in XIANYUE_WEST else ALIASES.get(t.get('name'),t.get('name',''))
        direction=t.get('oneway','yes' if k=='motorway' or t.get('junction')=='roundabout' else 'no')
        if direction=='-1': refs=refs[::-1]
        divided=direction in ('yes','true','1','-1')
        default=1 if ramp or not name else (3 if name in ('湖滨北路','莲前西路','莲前东路','嘉禾路') else 2)
        if divided and not ramp and not name and 'lanes' not in t:
            candidates=[]
            for i,j in ((0,1),(-1,-2)):
                x,z=nodes[refs[i]]; ex,ez=nodes[refs[j]]; dx,dz=ex-x,ez-z
                for ux,uz,count in ends[refs[i]]:
                    if dx*ux+dz*uz < -.97*math.hypot(dx,dz)*math.hypot(ux,uz):
                        candidates.append(count)
            if candidates: default=min(candidates)
        if wid in (51807894,652589191):
            # Lianban rotary below the viaduct. The Aug 2025 Vantor scene shows
            # a broad circulating deck; its lane subdivision is an estimate.
            default=3
        total=lane_count(t.get('lanes'),default if divided else max(2,default))
        reverse=0 if divided else lane_count(t.get('lanes:backward'),total//2)
        forward=lane_count(t.get('lanes:forward'),max(1,total-reverse))
        if name=='五缘大桥': forward,reverse=3,0
        if wid in coast: forward,reverse=2,0  # Finished cross-section supplied by XM-012.
        width=(forward+reverse)*3.35+1
        if 'width' in t:
            try: width=float(t['width'])
            except ValueError: pass
        width=max(3.4*(forward+reverse),min(width,4.4*(forward+reverse)+1))
        forward,reverse,width=CARRIAGEWAYS.get(wid,(forward,reverse,width))
        flags=int(t.get('bridge','no')!='no') + 2*int(ramp)
        layer=int(t.get('layer',1 if flags&1 else 0))
        if wid in XIANYUE_WEST or wid in XIANYUE_RAMPS:
            flags |= 1
            layer=max(1,layer)
        row=dict(id=wid,name=name,kind=kind,flags=flags,layer=layer,lanes=[forward,reverse],width=round(width,2),
                 points=[nodes[n] for n in refs],joins=[[i,n] for i,n in enumerate(refs)
                     if i in (0,len(refs)-1) or counts[n]>1 or n in GATE_APPROACH_ENDS])
        if len(set(row['points']))<2: continue
        output.append(row)
        for a,b in zip(row['points'],row['points'][1:]):
            if a!=b:
                lines.append(LineString([a,b])); render_meta.append((layer,kind,wid))
    tree=STRtree(lines); changes=[]
    by_id = {w['id']:w for w in output}
    for way in output:
        if (not way['name'] or way['lanes'][1] or way['flags'] or way['id'] in coast
            or way['name']=='五缘大桥'): continue
        shifts=[]
        for i,(x,z) in enumerate(way['points']):
            a=way['points'][max(0,i-1)]; b=way['points'][min(i+1,len(way['points'])-1)]
            dx,dz=b[0]-a[0],b[1]-a[1]; length=math.hypot(dx,dz); shift=0
            if length>.01:
                for ix in tree.query(Point(x,z),predicate='dwithin',distance=14):
                    _,_,other_id=render_meta[ix]; other=by_id[other_id]
                    if other_id==way['id'] or other['name']!=way['name'] or other['lanes'][1] or other['layer']!=way['layer']: continue
                    (sx,sz),(ex,ez)=lines[ix].coords; ux,uz=ex-sx,ez-sz; span=lines[ix].length
                    if dx*ux+dz*uz>-.95*length*span:continue
                    d=max(0,min(1,((x-sx)*ux+(z-sz)*uz)/span**2))
                    qx,qz=sx+d*ux-x,sz+d*uz-z
                    gap=(dz*qx-dx*qz)/length
                    if gap>1.5 and abs(dx*qx+dz*qz)<length*2:
                        shift=max(shift,min(1.8,((way['width']+other['width'])/2+.35-gap)/2))
            shifts.append(round(shift,2))
        if max(shifts)>.05: way['outward']=shifts
    for idx,r in enumerate(json.loads((ROOT/'public/geo/urban-streets.json').read_text())['roads']):
        k,f,l,*flat=r
        if k<1 or f&4: continue
        points=list(zip(flat[::2],flat[1::2])); keep=[]; matched=0
        for j,(a,b) in enumerate(zip(points,points[1:])):
            dx,dz=b[0]-a[0],b[1]-a[1]; size=math.hypot(dx,dz)
            num=max(1,math.ceil(size/10))
            for i in range(num):
                p=Point(a[0]+dx*(i+.5)/num,a[1]+dz*(i+.5)/num)
                def agrees(ix):
                    layer,kind,wid=render_meta[ix]
                    if k==1 and wid!=1388159487:return False
                    same_datum = (layer==l or (wid in XIANYUE_WEST and k>=4 and l>=0))
                    if not same_datum or abs(kind-k)>1:return False
                    (x,z),(xx,zz)=lines[ix].coords
                    return abs(dx*(xx-x)+dz*(zz-z))>.94*size*lines[ix].length
                hit=any(agrees(ix) for ix in tree.query(p,predicate='dwithin',distance=2.7))
                point=lambda t: [round(a[0]+dx*t/num,2),round(a[1]+dz*t/num,2)]
                if hit: matched+=1
                else:
                    start,end=point(i),point(i+1)
                    if not keep or keep[-1][-1]!=start: keep.append([start])
                    keep[-1].append(end)
        if matched:
            # Guard against future changes to the ordered legacy tile set.
            fragments=[]
            for line in keep:
                if len(set(map(tuple,line)))>1:
                    fragments.append([v for p in LineString(line).simplify(.04).coords for v in p])
            changes.append([idx,[*r[:5],*r[-2:],len(r)],fragments])
    ids={r['id'] for r in output}
    # Refit the two Hubin South slip mouths after matching the source tile
    # centre lines. Keep their shared nodes and indices (see roads-01).
    for way in output:
        for i, node in way['joins']:
            if node == 1425909453:
                way['points'][i] = (-3865.8, 941.9)
            if node == 1223210875:
                way['points'][i] = (-2912.7, 721.0)
        if way['id'] == 129196603:
            assert len(way['points']) == 6 and len(way['joins']) == 2
            way['points'][1:-1] = [(-2925.5, 702.5), (-2927.0, 690.0),
                                   (-2924.0, 681.0), (-2914.0, 670.5)]
    result={'ways':output,'restrictions':[v for v in restrictions.values() if v[1] in ids and v[2] in ids],
            'tileChanges':changes}
    (ROOT/'src/island-road-survey.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(output),'ways;',len(changes),'replaced or clipped legacy records;',len(result['restrictions']),'turn restrictions')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    bake(parser.parse_args().directory)
