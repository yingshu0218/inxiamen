"""Check the nine Haicang observations, optionally against the original raster crops."""
from pathlib import Path
import hashlib
import sys

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import transform

from bay_survey import ROOT, read

REPORT = ROOT/'tools/data/bay-approach/construction.json'
POLYGONS = [b['ring'] for group in read(ROOT/'src/haicang-avenue/survey.json').values()
            for b in group if b['type']=='frame']


def pixels(crop, indices, touch):
    with rasterio.open(crop) as ds:
        values = ds.read(indices)
        for ring in POLYGONS:
            x,z = np.asarray(ring+[ring[0]]).T
            xx,yy = transform('EPSG:4326',ds.crs,118.125+x/101220,24.48-z/111100)
            poly = dict(type='Polygon',coordinates=[list(zip(xx,yy))])
            mask = geometry_mask([poly],ds.shape,ds.transform,invert=True,all_touched=touch)
            assert mask.any() and np.isfinite(values[:,mask]).all()
            yield values[:,mask]


def measure(directory, scene):
    date,kind = scene['date'],scene['layer']
    def read_values(layer, bands, touch=False):
        file = directory/f'{date}-{layer}.tif'
        assert hashlib.sha256(file.read_bytes()).hexdigest()==scene['sha256'][layer],file
        return list(pixels(file,bands,touch))

    if kind=='S2':
        color = read_values('visual',[1,2,3])
        classes = read_values('scl',[1],True)
        return [dict(n=v.shape[1],rgb=round(float(v.mean()),1),scl=np.unique(c).tolist())
                for v,c in zip(color,classes)]
    if kind=='S1':
        channels = read_values('s1',[1,2])
        # The RTC product stores linear intensities. Compare only like orbits.
        return [dict(n=v.shape[1],db=[round(float(10*np.log10(np.median(x))),1) for x in v])
                for v in channels]
    assert kind=='L9'
    return [np.unique(v).tolist() for v in read_values('landsat',[1],True)]


def main(directory=None):
    doc = read(REPORT)
    assert [r['ring'] for r in doc['observations']]==POLYGONS and len(POLYGONS)==9
    assert all(r['completion']=='unverified' for r in doc['observations'])
    days = set()
    for scene in doc['scenes']:
        kind,date = scene['layer'],scene['date']
        assert (kind,date) not in days and len(scene['samples'])==9
        days.add((kind,date))
        assert date.replace('-','') in scene['item']
        if directory:
            assert measure(directory,scene)==scene['samples'],scene['item']
        if kind=='S2' and date>'2026-12-03':
            assert all(v['scl']==[9] for v in scene['samples'])
        if kind=='L9':
            # dilated cloud, cirrus, cloud or cloud shadow
            assert all(all(qa & 30 for qa in group) for group in scene['samples'])
        if kind=='S1':
            assert scene['relativeOrbit']==40 and scene['pass']=='ascending'
    assert {('S2','2026-12-03'),('S1','2026-12-23'),('L9','2026-12-22')} <= days
    print(len(POLYGONS),'sites,',len(days),'scenes,',
          'raster samples verified' if directory else 'observation inventory verified')


if __name__ == '__main__':
    main(Path(sys.argv[1]) if len(sys.argv)>1 else None)
