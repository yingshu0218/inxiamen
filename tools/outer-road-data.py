# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "mapbox-vector-tile>=2,<3"]
# ///
"""Retrieve only OpenFreeMap tiles intersecting the six approach areas."""
import gzip,hashlib,json,math,sys,urllib.request
from pathlib import Path
import mapbox_vector_tile as mvt
from shapely.geometry import LineString,box
from collections import Counter
import shapely
areas={
 'civic':(-8050,-13720,-6070,-12100),
 'garden':(-7250,-12090,-5450,-9730),
 'lehai':(-2680,-12600,-1220,-11120),
 'north':(-4490,-11540,-2750,-9800),
 'expo':(7380,-9820,9670,-7290),
 'bay':(-9550,-2410,-7320,380),
}
version='20261122_124456_pt'
def tile(x,z):
 return int((298.125+x/101220)/360*16384),int((1-math.asinh(math.tan(math.radians(24.48-z/111100)))/math.pi)*8192)
def geo(i,j,u,v):
 lon=(i+u/4096)/16384*360-180
 lat=math.degrees(math.atan(math.sinh(math.pi*(1-(j+v/4096)/8192))))
 return (round((lon-118.125)*101220,2),round((24.48-lat)*111100,2))
def roads(root):
 root.mkdir(parents=True, exist_ok=True)
 data={}; meta={}
 for name,bounds in areas.items():
  window=box(*bounds)
  i,j=tile(*bounds[:2]); a,b=tile(*bounds[2:])
  lines=[]
  for x in range(i,a+1):
   for y in range(j,b+1):
    url=f'https://tiles.openfreemap.org/planet/{version}/14/{x}/{y}.pbf'
    filename=root/f'{x}-{y}.pbf'
    if not filename.exists():
     with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Xiamen-Coastal-Flight/1.0 offline area bake'}),timeout=18) as res: blob=res.read()
     filename.write_bytes(blob)
    blob=filename.read_bytes()
    meta[url]=hashlib.sha256(blob).hexdigest()
    layers=mvt.decode(gzip.decompress(blob)if blob[:2]==b'\x1f\x8b' else blob,default_options={'y_coord_down':True})
    for f in layers['transportation']['features']:
     props=f['properties']
     g=f['geometry']
     if 'LineString' not in g['type']:continue
     for c in g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]:
      line=LineString(geo(x,y,*p)for p in c)
      if not window.intersects(line):continue
      lines.append([f.get('id'),props,list(line.coords)])
  print(name,len(lines),Counter(r[1]['class'] for r in lines))
  data[name]=lines
 (root/'source.json').write_text(json.dumps(data,ensure_ascii=False))
 (root/'sources.json').write_text(json.dumps(meta,indent=2))
if __name__=='__main__':roads(Path(sys.argv[1]))
