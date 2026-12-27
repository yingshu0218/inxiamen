"""Three metre material control and cleared canopy samples in the bay corridor.
Vantor sheets are reference-only. All colours below are from the project palette.
"""
from pathlib import Path
import runpy
import sys

from PIL import Image
import numpy as np
import rasterio.features
from scipy import ndimage
import shapely as sh

from bay_survey import ROOT, AREA, BAY, layer, read
from bay_data import records
from bay_links import LINKS

base = runpy.run_path(str(Path(__file__).with_name('prepare-ground-materials.py')))
coherent = base['coherent']
SIZE = 4000,3720
FRAME = rasterio.transform.from_origin(BAY[0],BAY[1],2,-2)
OUT = ROOT/'public/geo'


def draw(shapes):
    return rasterio.features.rasterize(((s,1) for s in shapes),SIZE,transform=FRAME,dtype='uint8').astype(bool)


def canopy(patch, clear):
    # Jitter in 16 m cells, with a wider spacing on sparse street edges.
    rng = np.random.default_rng(201812)
    y,x = np.mgrid[3:SIZE[0]-3:8,3:SIZE[1]-3:8].reshape(2,-1)
    x += rng.integers(-2,3,len(x))
    y += rng.integers(-2,3,len(y))
    pick = patch[y,x] & clear[y,x]
    x,y = x[pick],y[pick]
    size = rng.uniform(7,13,len(x))
    bits = np.rint(size*8)+256*rng.integers(0,4,len(x))
    pts = np.stack([x*2-14599,y*2-3399,bits],axis=1).astype('<i2')
    from scipy.spatial import cKDTree
    cargo = read(ROOT/'src/coast/bay-yards.json')['stacks']
    distance,_ = cKDTree(np.asarray(cargo)[:,:2]/10).query(pts[:,:2])
    pts = pts[distance>10.5]
    print('trees',len(pts),flush=True)
    pts.tofile(OUT/'bay-canopies.bin')


def bay(root):
    r,g,b = np.asarray(Image.open(root/'sat.png'),dtype=np.float32).transpose(2,0,1)
    latest = np.asarray(Image.open(root/'haicang.png'),dtype=np.float32)
    rr,gg,bb = latest.transpose(2,0,1)
    green = coherent((g>r*1.06+1)&(g>b*1.08)&(g>31),8)
    # Discard superseded vegetation inside the boundary of a new large worksite.
    change = coherent((rr>gg*1.04)&(rr>135)&(bb>90),12)
    green &= ~np.repeat(np.repeat(change,5,0),5,1)
    earth = coherent((r>g*1.14)&(g>b*1.1)&(r>115),240)
    built = layer(root,'existing')
    houses = []
    for record in read(root/'city.json')['bodies']:
        v = record['volume']
        if -14750<v['x']<-7000 and -3550<v['z']<4750:
            houses.append(sh.Polygon(v['rings'][0],v['rings'][1:]).buffer(0))
    footprint = draw(houses)
    water = draw([layer(root,'water')])
    pavement = draw([layer(root,'edge'),layer(root,'paths'),layer(root,'prior')])
    plan = read(LINKS)
    basins = [sh.Point(x,z).buffer(r) for x,z,r in plan['basins']]
    reserved = draw([built,*basins,*(sh.Polygon(q) for q in plan['porticos'])])
    inside = draw([AREA])
    # An outside collar avoids contact with the road edge or any footprint.
    forbidden = ndimage.maximum_filter(reserved|footprint|water|pavement|~inside, size=7)
    canopy(ndimage.minimum_filter(green, size=2), ~forbidden)
    industry = []
    for k,p,_,q in records(root):
        if k=='landuse' and p.get('class')=='industrial' and AREA.intersects(q):
            industry.append(q)
    ground = np.empty((*SIZE,3),dtype=np.uint8)
    ground[:] = (0,114,0)
    ground[draw(industry)] = (0,146,0)
    ground[draw([g.boundary.buffer(3) for g in industry])] = (0,72,0)
    ground[earth] = (0,95,255)
    ground[green] = (255,98,0)
    ground[green & coherent(g>88,50)] = (255,179,0)
    ground[green & coherent(g<64,25)] = (255,37,0)
    # Separate hardstands by their mapped perimeter, keeping tree belts.
    tones = {'freight':152,'works':133,'plant':141,'civic':170}
    for style,ring in plan['plots']:
        plot = draw([sh.Polygon(ring)]) & ~green
        ground[plot] = (0,85,0)
        ground[ndimage.binary_erosion(plot,iterations=2)] = (0,tones[style],0)
    # Curbs, loading aprons and contact shadows are tied to real geometry.
    ground[ndimage.maximum_filter(footprint,size=9)&~green] = (0,158,0)
    ground[ndimage.maximum_filter(footprint,size=5)] = (0,182,0)
    ground[ndimage.maximum_filter(footprint,size=3)] = (0,101,0)
    ground[footprint] = (0,52,0)
    ground[ndimage.maximum_filter(pavement,size=3)&~green] = (0,174,0)
    ground[pavement] = (0,98,0)
    ground[water] = (0,83,0)
    ground[draw(basins)] = (0,72,0)
    Image.fromarray(ground).resize((2480,2667),Image.Resampling.BOX).save(
        OUT/'bay-materials.webp',lossless=True,method=4)


def regional():
    # Retain the regional chart for the 2-D route panel. Only the alpha (sea
    # coverage) is preserved verbatim in the separate 3-D control texture.
    chart = np.asarray(Image.open(OUT/'arrival-coast.webp'))
    r,g,b = chart[:,:,:3].astype(np.float32).transpose(2,0,1)
    green = coherent((g>r*1.05)&(g>b*1.04),6)
    woods = coherent((g<92)&(g>r*1.08),18)
    earth = coherent((r>g*1.13)&(g>b*1.14)&(r>139),15)
    inland = coherent((b>r*1.15)&(g>r*1.1)&(b>g*.88),10)
    result = np.zeros_like(chart)
    result[:,:,:3] = (0,117,0)
    result[green,:3] = (255,118,0)
    result[woods,:3] = (255,34,0)
    result[earth,:3] = (0,112,255)
    # Reserved negative of ordinary pavement tone represents upland water.
    result[inland,:3] = (0,0,0)
    result[:,:,3] = chart[:,:,3]
    Image.fromarray(result).save(OUT/'arrival-materials.webp',lossless=True,method=5)
    assert np.array_equal(np.asarray(Image.open(OUT/'arrival-materials.webp'))[:,:,3],chart[:,:,3])


if __name__=='__main__':
    regional()
    bay(Path(sys.argv[1]))
