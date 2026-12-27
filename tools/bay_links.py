"""Small additions to the Haicang street survey, in the city's metre frame."""
from functools import lru_cache
from pathlib import Path
import json
import numpy as np
import shapely as sh

LINKS = Path(__file__).parent/'data/bay-approach/links.json'
# Keep both sides of the covered entrance and its complete turning circle.
LOOP = sh.box(-7160,-2051,-7076,-1972)
# The three connected walks on piles are part of a larger tile feature.
# Identify the deck by its spatial extent as well as the feature group.
PIER = sh.box(-7610,-1538,-7260,-1199)
WALKS = {1650548450, 12489806250, 7880820300, 10935587420, 7648844450,
         10935587330, 13414466660, 13303397980, 8376837470, 1741963920}


def slipways(lines):
    return [sh.LineString(xz) for kind,_,_,_,key,xz in lines
            if kind=='path' and key==7880820300 and PIER.covers(sh.LineString(xz))
            and sh.LineString(xz).length>35 and max(z+x for x,z in xz)>-8800]


@lru_cache(maxsize=1)
def survey():
    return json.loads(LINKS.read_bytes())


def deck_runs(lines):
    walks = slipways(lines)
    assert len(walks)==3 and 657<sum(g.length for g in walks)<658
    return walks+[sh.LineString(points) for points in survey()['deckPaths']]


def decks(lines):
    # Union the runs before extracting the outer railing. Crossing branches
    # and observation platforms must remain open to pedestrians.
    return sh.union_all([walk.buffer(1.25,cap_style=2,join_style=2,mitre_limit=1.5)
                         for walk in deck_runs(lines)]+[sh.Polygon(p) for p in survey()['platforms']])


def supplements():
    # Access courts and independently identified alleys have no OSM id.
    for width,points in survey()['streets']:
        yield ['service' if width>=3.5 else 'path',width,False,False,None,points]


def promenade(lines, paths, wet, hydro, bridges):
    # Recover shore walks cut by the five-metre terrain guard. Keep the
    # vector water polygons as a hard limit outside verified crossings.
    walks = sh.union_all([sh.LineString(xz).buffer(w/2+.15, cap_style=3, join_style=2)
                          for kind,w,_,_,key,xz in lines if kind=='path' and key in WALKS])
    pier = decks(lines)
    # Widen the inside of this bend only. The original centreline passes
    # close to water and loses half its width when cut against the bank.
    bend = sh.LineString([(-7810.86,-1022),(-7796.74,-1008.44)]).buffer(2.75,cap_style=3)
    paths = sh.union_all([paths,bend,pier])
    walks = sh.union_all([walks,bend,pier])
    # Two corners of the concrete seawall turn inside the generalized bay.
    corners = sh.union_all([sh.box(-8056,-758,-8021,-729), sh.box(-7974,-822,-7956,-805)])
    hard = hydro.difference(sh.union_all([pier, corners, bridges]))
    return paths.difference(wet.difference(walks)).difference(hard)


def deck_height(xz, heights, centre):
    # The low-resolution terrain descends below the waterline. At the six
    # landings blend the deck level back into the path on land.
    band = ((xz[...,0]>-8020)&(xz[...,0]<-7240)&(xz[...,1]>-1560)&(xz[...,1]<-715))
    if band.any():
        distance = sh.distance(sh.points(xz[band]), centre)
        ramp = np.clip((18-distance)/15, 0, 1)
        heights[band] += ramp * np.maximum(0, 2.56-heights[band])


def boardwalk(lines):
    walks = deck_runs(lines)
    outline = decks(lines)
    openings = sh.union_all(sh.buffer(sh.points(survey()['landings']),1.8))
    rails = outline.boundary.difference(openings)

    def points(line):
        return np.round(sh.get_coordinates(line),3).tolist()

    piles = []
    rims = [sh.Polygon(p).buffer(-2).exterior for p in survey()['platforms']]
    for walk in [*walks,*rims]:
        n = int(np.ceil(walk.length/8))
        for p in sh.line_interpolate_point(walk,(np.arange(n)+.5)/n,normalized=True):
            if all(p.distance(other)>2 for other in piles):
                piles.append(p)
    slabs = []
    for shape in sh.get_parts(outline):
        assert not shape.interiors
        slabs.append(points(shape.exterior)[:-1])
    return dict(rails=[points(run) for run in sh.get_parts(rails)],
                piles=points(piles), slabs=slabs, canopies=survey()['canopies'])
