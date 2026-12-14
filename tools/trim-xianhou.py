# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Clip only the five legacy envelopes on the existing county village lane."""
import hashlib,json,sys
from pathlib import Path
from shapely.geometry import LineString,Polygon
from shapely import set_precision
source=Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(source).hexdigest()=='493bb443d9da5c1d34a4bddfb8e2700c2e2f749161d99dd8b91462b86dae6f64'
roads=json.loads(Path('public/geo/urban-streets.json').read_text())['roads']
flat=next(r[3:] for r in roads if r[:5]==[1,0,0,2413,-5608])
line=LineString(list(zip(flat[::2],flat[1::2])))
assert flat[-2:]==[2195,-5368]
# Source carriageway is 5.4 m. Keep a 0.4 m tolerance on either side for
# bend mitres and the approximated wall bases of the old merged buildings.
street=line.buffer(3.1,join_style='mitre')
def rings(p):
 return [[list(x)for x in r.coords[:-1]]for r in [p.exterior,*p.interiors]]
source_info=json.loads(Path('src/ordinary-surveys/xm-006-xianhou.json').read_text())['source']
result={'version':1,'district':'湖里','label':'县后社中段 · 旧合并体量与通行廊道',
 'source':{'surveyDate':'2026-12-12','originalCapture':'2025-01-19',
  'coverageXZ':[2170,-5640,2430,-5350],
  'reference':source_info['reference'],'imagery':'Esri World Imagery / Vantor LG02, 0.34 m, 8.47 m nominal accuracy',
  'coarseReference':source_info['coarseReference'],'coarseRecheck':'2026-11-30',
  'lane':list(line.coords),'ordinaryBaseline':'a1bf7077f152',
  'limits':'沿用现有 urban-streets 道路，按两侧各 3.1 米裁去伸入路幅的旧体量。原拍仅可辨街巷和密集村屋，局部遮挡。分片不作楼栋计数，沿用估算高度，未确认产权边界及车辆通行权限。'},
 'buildings':[],'retire':[]}
for record in json.loads(source)['bodies']:
 row=record['volume']
 if abs(row['x']-2300)>240 or abs(row['z']+5500)>180:continue
 poly=Polygon(row['rings'][0],row['rings'][1:])
 if not street.intersects(poly):continue
 assert not row.get('id') and not row.get('base') and not row.get('mappedHeight')
 # Keep the millimetre-rounded replacement inside the original footprint.
 # Otherwise diagonal cuts can protrude into the approved courtyard paving.
 keep=set_precision(poly.buffer(-.0015,join_style='mitre').difference(street),.001)
 assert poly.covers(keep)
 parts=list(getattr(keep,'geoms',[keep]))
 assert all(p.area>90 and p.is_valid and p.distance(line)>3.098 for p in parts)
 result['retire'].append({'rings':row['rings'],'base':0,'keep':[rings(p)for p in parts]})
assert len(result['retire'])==5
Path('src/ordinary-surveys/xm-028-xianhou.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
