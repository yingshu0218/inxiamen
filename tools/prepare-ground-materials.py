"""Compile a material control map, not a colour photograph.
Usage: python tools/prepare-ground-materials.py WORKDIR
Inputs from bay_data.py, the ordinary city export and Sentinel-2 L2A TCI, Dec 3 2026.
"""
from pathlib import Path
import gzip
import hashlib
import sys

import numpy as np
from PIL import Image
import rasterio
import rasterio.warp
from rasterio.features import rasterize
from scipy import ndimage
import shapely as sh

from bay_data import EXTENT, records
from bay_survey import ROOT, read, write

SIZE = 4096, 3450
TRANSFORM = rasterio.transform.from_bounds(-19000,16000,19000,-16000,2*SIZE[0],2*SIZE[1])

# Coverage of vegetation / reflectance within the material family / bare soil.
# A white factory roof, its shadow and a neighbour's roof are the same paving.
MATERIALS = {
    'city': (0,117,0), 'works':(0,146,0), 'public':(0,161,0), 'residence':(0,125,0),
    'forest':(255,32,0), 'grove':(255,87,0), 'lawn':(255,193,0), 'field':(255,146,0),
    'soil':(0,97,255), 'sand':(0,233,255), 'wet':(255,55,0),
    'curb':(0,169,0), 'apron':(0,143,0), 'foot':(0,81,0)
}
CLASSES = {
    'works':('industrial','railway','bus_station','commercial','retail'),
    'public':('school','university','college','hospital','stadium','kindergarten'),
    'residence':('residential',),
    'field':('farmland','farm','orchard','vineyard','allotments'),
    'lawn':('grass','pitch','garden','grassland','recreation_ground','park','meadow'),
    'grove':('scrub','heath','cemetery'),
    'forest':('wood','forest'),
    'wet':('wetland','marsh'),
    'sand':('sand','beach'),
    'soil':('quarry','bare_rock','scree','brownfield')
}


def optical(root):
    # EPSG:32650 TCI -> a north-up geographic grid with 10 m scene cells.
    result = np.zeros((3,3200,3800),np.uint8)
    for stem,cols in [('2026-12-03',3800),('west',630)]:
        with rasterio.open(root/(stem+'.tif')) as src:
            a = np.zeros((3,3200,cols),np.uint8)
            rasterio.warp.reproject(rasterio.band(src,[1,2,3]), a,
                dst_transform=rasterio.transform.from_bounds(
                    118.125-19000/101220,24.48-16000/111100,
                    118.125+(-19000+cols*10)/101220,24.48+16000/111100,cols,3200),
                dst_crs='EPSG:4326',resampling=rasterio.warp.Resampling.bilinear)
            result[:,:,:cols] = np.where(result[:,:,:cols]==0, a, result[:,:,:cols])
    assert result.sum(axis=0).min()>0
    return result


def coherent(mask, size):
    labels,n = ndimage.label(ndimage.median_filter(mask,size=3))
    keep = np.bincount(labels.ravel(),minlength=n+1)>=size
    keep[0] = False
    return keep[labels]


def vector_groups(root):
    keys = {c:m for m,tags in CLASSES.items() for c in tags}
    grouped = {m:[] for m in CLASSES}
    for name,p,_,poly in records(root):
        if name not in ('landcover','landuse','park'):
            continue
        material = keys.get(p.get('subclass'),keys.get(p.get('class')))
        if material and poly.area>12:
            grouped[material].append(poly)
    return grouped


def classify(root, bands):
    labels = {k:i for i,k in enumerate(MATERIALS)}
    groups = vector_groups(root)
    grid = rasterize(((p,labels[m]) for m,polys in groups.items() for p in polys),
                     (SIZE[1]*2,SIZE[0]*2),transform=TRANSFORM,dtype='uint8')
    def up(mask):
        return np.asarray(Image.fromarray(mask).resize((grid.shape[1],grid.shape[0]),Image.Resampling.NEAREST))
    # Suppress isolated colour blobs, including bright work yards and parked
    # vehicles. Radiance and roof colour never reach the shader as albedo.
    r,g,b = bands.astype(np.float32)
    green = (g>r*1.06+1)&(g>b*1.06)&(g>30)
    foliage = up(coherent(green,8))
    woods = up(coherent(green&(g<87),16))
    exposed = up(coherent((r>g*1.14)&(g>b*1.16)&(r>136),32))
    fallback = grid==labels['city']
    grid[fallback & exposed] = labels['soil']
    grid[foliage & (grid<=labels['residence'])] = labels['grove']
    grid[woods & (grid==labels['grove'])] = labels['forest']
    # Keep mapped woods and fields intact. Leave unmapped water to the coast
    # and inland masks. No inferred shorelines from sea colour.
    return grid,labels,{m:len(polys) for m,polys in groups.items()}


def compile_map(root):
    bands = optical(root)
    grid,labels,stats = classify(root,bands)
    print('vectors',sum(stats.values()),stats,flush=True)
    city = read(root/'city.json')['bodies']
    polygons = []
    for record in city:
        v = record['volume']
        if v.get('base'):
            continue
        rings = v['rings']
        polygons.append(sh.Polygon(rings[0],rings[1:]))
    placed = rasterize(((p,1) for p in polygons),grid.shape,transform=TRANSFORM,dtype='uint8')
    # Derive aprons from the final placed geometry, not legacy satellite roofs.
    domain = grid<=labels['residence']
    zone = ndimage.maximum_filter(placed, size=5)>0
    grid[domain & zone] = labels['apron']
    zone = ndimage.maximum_filter(placed, footprint=ndimage.generate_binary_structure(2,1))>0
    grid[zone & (domain | (grid==labels['soil']))] = labels['curb']
    grid[placed>0] = labels['foot']
    lut = np.array(list(MATERIALS.values()),np.uint8)
    pixels = Image.fromarray(lut[grid]).resize(SIZE,Image.Resampling.BOX)
    output = ROOT/'public/geo/ground-materials.webp'
    pixels.save(output,lossless=True,method=5)
    assert np.array_equal(pixels,Image.open(output))
    summary = dict(extentXZ=EXTENT,dimensions=SIZE,supersampling=2,areaPolygons=stats,
                   footprints=len(polygons),materials=dict(zip(MATERIALS,np.bincount(grid.ravel()).tolist())),
                   sha256=hashlib.sha256(output.read_bytes()).hexdigest())
    write(root/'materials.json',summary)
    print(summary)


if __name__=='__main__':
    compile_map(Path(sys.argv[1]))
