# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3", "numpy>=2"]
# ///
"""Cut mapped surface streets against the actual triangle mesh. Run after
outer-road-data.py and outer-road-base.mjs. Inputs are in the local XZ frame."""
from pathlib import Path
import numpy as np
import shapely as sh
from shapely.geometry import LineString,Polygon,box
import sys,json,gzip,hashlib,math
regions={
 'civic':(-8050,-13720,-6070,-12100),
 'garden':(-7250,-12090,-5450,-9730),
 'lehai':(-2680,-12600,-1220,-11120),
 'north':(-4490,-11540,-2750,-9800),
 'expo':(7380,-9820,9670,-7290),
 'bay':(-9550,-2410,-7320,380),
}
labels=['集美市民广场周边','园博苑西岸','集美大桥乐海路','厦门大桥集美侧','翔安国博外围','海沧湾滨水']
base=Path(sys.argv[1])
raw=Path(sys.argv[2])
def read(file):return json.loads(Path(file).read_text())
source=read(raw/'source.json')
ground=read(base/'base.json')
model=read(base/'after.json')['bodies']
def local(x,z):
 return any(a-160<x<c+160 and b-160<z<d+160 for a,b,c,d in regions.values())
barriers=[Polygon(v['rings'][0],v['rings'][1:]).buffer(.45,join_style=2)for row in model if local((v:=row['volume'])['x'],v['z'])and not v.get('base')]
barriers.extend(box(*b)for b in ground['water']+ground['overpass'])
barriers.extend(Polygon(r).buffer(.18)for r in ground['parks'])
barriers.extend(sh.polygons(np.asarray(ground['dedicated'])))
# Exclude the whole graded square/underpass, exhibition halls, temporary
# approach works at Haicang, and above-ground rail and ramp corridors.
def rotated(origin,angle,u,v,a,b):
 def to(p,q):return origin[0]+math.cos(angle)*p-math.sin(angle)*q,origin[1]+math.cos(angle)*q+math.sin(angle)*p
 return Polygon([to(u,v),to(a,v),to(a,b),to(u,b)])
barriers.extend([rotated([-7041.99,-13043.91],-.5550147021,-152,-156,154,785),
                 rotated([8034.03,-8674.58],.87499694,-175,-483,998,394),
                 box(-8570,-2410,-7320,-2100)])
def collect(rings):
 return sh.union_all(sh.make_valid(np.array(rings,dtype=object)),grid_size=.002).buffer(0)
protected=collect(barriers)
del model,barriers
print('protected',round(protected.area),flush=True)
terrain=np.asarray(ground.pop('terrain'))
xz=terrain[:,:,[0,2]]
grid=sh.polygons(xz)
tree=sh.STRtree(grid)
width={'minor':5.4,'tertiary':8.6,'secondary':12.6,'primary':14.8,'trunk':16.0}
def collect_lines(records,clip):
 for idx,p,coords in records:
  kind=p.get('class')
  if kind not in width or p.get('brunnel') or p.get('layer',0)!=0 or p.get('access') in ['no','private'] or p.get('ramp'):continue
  path=LineString(coords)
  if path.length<5 or not path.intersects(clip):continue
  w=width[kind]
  if p.get('oneway'):w=max(4.5,w*.68)
  yield path,w,kind,idx
def poly_parts(shape):
 for a in sh.get_parts(shape):
  if a.geom_type=='Polygon' and a.area>.005:yield a
  elif a.geom_type in ['GeometryCollection','MultiPolygon']:yield from poly_parts(a)
def triangles(shape):
 # Cut before triangulation, sharing every edge with the source elevation grid.
 polygons=list(poly_parts(shape)); cells,ids=tree.query(polygons,predicate='intersects')
 parts=sh.intersection(np.array(polygons,dtype=object)[cells],grid[ids])
 inside=sh.area(parts)>.001
 tri,partsIndex=sh.get_parts(sh.constrained_delaunay_triangles(parts[inside]),return_index=True)
 keep=sh.area(tri)>.001
 pts=sh.get_coordinates(tri[keep]).reshape(-1,4,2)[:,:3]
 ground=terrain[ids[inside][partsIndex[keep]]]
 m=ground[:,1:,:]-ground[:,:1,:]
 n=np.cross(m[:,0,:],m[:,1,:])
 dis=pts-ground[:,:1,[0,2]]
 h=ground[:,:1,1]-(dis*n[:,None,[0,2]]).sum(axis=2)/n[:,1:2]+.16
 v=np.stack((pts[:,:,0],h,pts[:,:,1]),axis=2)
 a=v[:,1,:]-v[:,0,:]; b=v[:,2,:]-v[:,0,:]
 flip=np.cross(a,b)[:,1]<0
 v[flip]=v[flip,::-1,:]
 uniq,idx=np.unique(np.rint(v.reshape(-1,3)*1000).astype(np.int32),axis=0,return_inverse=True)
 return [uniq.tolist(),idx.reshape(-1).tolist()]
packets=[]; tests={}; plots={}
for (name,bounds),label in zip(regions.items(),labels):
 clip=box(*bounds)
 selected=list(collect_lines(source[name],clip))
 # Union the pavement before cutting a border. At the intersection the
 # median and edge stop precisely where the two roadbeds meet.
 def ribbon(d):
  return collect([r.buffer(w*.5+d,cap_style=2,join_style=2,mitre_limit=1.5)for r,w,k,i in selected])
 roadway=ribbon(0)
 blocks=protected.intersection(clip).buffer(.10,join_style=2)
 surface=clip.difference(blocks)
 road=roadway.intersection(surface).simplify(.05,preserve_topology=True)
 # A narrow aggregate shoulder, widened along mapped main roads. No
 # inferred entrances, lane counts, signals, or pedestrian access.
 whole=collect([r.buffer(w*.5+(.57 if k=='minor' else 1.35),cap_style=2,join_style=2,mitre_limit=1.5)for r,w,k,i in selected])
 edge=whole.intersection(surface).difference(road)
 edge=edge.simplify(.035,preserve_topology=True).difference(road)
 layers=[triangles(q) for q in [road,edge]]
 packet={'id':name,'label':label,'surfaces':layers}
 packets.append(packet)
 lines=sh.union_all([r for r,w,k,i in selected],grid_size=.01).intersection(road)
 samples=[]
 for line in sh.get_parts(lines):
  if line.geom_type!='LineString' or line.length<1:continue
  samples.extend([list(line.interpolate(x).coords[0]) for x in np.arange(.5,line.length-.5,5)])
 tests[name]={'bounds':bounds,'sourceRecords':len(selected),'centrelinesM':round(lines.length,1),'streetM2':round(road.area,1),
  'shoulderM2':round(edge.area,1),'overlapM2':round(road.intersection(edge).area,4),
  'protectedOverlapM2':round(road.intersection(protected).area,4),'triangles':[len(t)//3 for _,t in layers],
  'checks':len(samples)}
 print(name,tests[name],flush=True)
 plots[name]=samples
(root:=Path('public/geo')).mkdir(exist_ok=True)
encoded=gzip.compress(json.dumps(packets,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
filename='outer-streets-'+hashlib.sha256(encoded).hexdigest()[:12]+'.json.gz'
(root/filename).write_bytes(encoded)
Path('src/streaming/outer-roads.json').write_text(json.dumps({'file':'/geo/'+filename})+'\n')
(raw/'network.json').write_text(json.dumps(tests,indent=2))
(raw/'checks.json').write_text(json.dumps(plots,separators=(',',':')))
print(filename,len(encoded))
