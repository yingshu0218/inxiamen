"""Bake gate columns clear of traffic and cargo rows clear of other uses."""
import math
import sys
from pathlib import Path
import numpy as np
import shapely as sh

from bay_survey import ROOT, layer, parts, read, write
from bay_links import LINKS, boardwalk

# One start point, direction (degrees), run, number of rows and spacing per
# loading group, traced on the 2025-09-16 and 2025-03-20 sheets. Cargo is transient.
YARDS = [
    (-12004,2247,126,235,2,10), (-11963,2273,126,235,2,10),
    (-11913,2318,126,178,2,10), (-11876,2345,126,178,2,10),
    (-11739,2673,26,211,4,11), (-11600,2661,14,70,5,11),
    (-11442,2568,12,180,3,11), (-11475,2674,10,187,3,11),
    (-11493,2748,10,188,3,11), (-11514,2820,10,211,3,11),
    (-11940,2825,102,185,3,12), (-12000,2826,102,149,2,11),
    (-12476,1592,28,127,3,10), (-12271,1436,29,108,2,11),
    (-12357,1953,119,151,2,11), (-12290,1687,30,165,3,10),
    (-11813,1935,33,168,3,10), (-12157,1395,121,104,2,12),
    (-8290,3498,91,258,3,10), (-9350,3749,-1,500,3,11),
    (-9660,4014,4,88,3,12)
]
for x,z,run,n in [(-12285,3019,306,9),(-11935,3081,297,9),(-11586,3215,253,8),
                  (-11283,3277,281,8),(-10967,3350,366,8)]:
    for row in range(n):
        YARDS.append((x-row*11,z+row*50,12,run,3,10.6))
for x in [-9530,-9301,-9066]:
    for z in range(3815,4130,63):
        YARDS.append((x,z,2,190,3,10))


def main(root):
    gates = []
    barrier = [layer(root,k) for k in ['edge','paths','existing','water']]
    tree = sh.STRtree([g for m in barrier for g in parts(m)])
    survey = read(ROOT/'src/ordinary-surveys/xm-022-haicang-approach.json')
    for row in survey['retire'][:9]:
        ring = row['rings'][0]
        poly = sh.Polygon(ring)
        # Place paired pillars only where both the deck and the ground permit.
        a,b,c,d = np.array(poly.minimum_rotated_rectangle.exterior.coords[:4])
        u,v = b-a,d-a
        if np.linalg.norm(v)>np.linalg.norm(u):
            u,v = v,u
        length = np.linalg.norm(u)
        width = np.linalg.norm(v)
        posts = []
        support = poly.buffer(-1.2)
        for i in np.linspace(.06,.94,max(3,math.ceil(length/14))):
            for j in [.14,.86]:
                for dj in (0,.1,-.1,.24,-.24,.35,-.35):
                    x,z = a+u*i+v*(j+dj)
                    pt = sh.Point(x,z)
                    if not support.contains(pt) or len(tree.query(pt,predicate='dwithin',distance=1.65)):
                        continue
                    if all(math.hypot(xx-x,zz-z)>3.4 for xx,zz in posts):
                        posts.append([round(x,2),round(z,2)])
                    break
        if length<18:
            ring = [[-13342.5,-856],[-13328.25,-851.75],[-13325.3,-861.6],[-13339,-866]]
            posts = [[-13340,-858],[-13338,-864],[-13328,-860],[-13330,-854]]
        assert len(posts)>=3 and all(not len(tree.query(sh.Point(*p),predicate='dwithin',distance=1.08)) for p in posts)
        print('gate',list(map(round,poly.centroid.coords[0])),round(length),round(width),len(posts))
        gates.append([ring,posts])
    rng = np.random.default_rng(213)
    stacks = []
    occupied = set()
    for x,z,deg,run,n,step in YARDS:
        a = math.radians(deg)
        co,si = math.cos(a),math.sin(a)
        for i in range(n):
            for gap in np.arange(7,run-6,13.5):
                if rng.random()<.21:
                    continue
                px = int(round((x+gap*co-step*i*si)*10))
                pz = int(round((z+gap*si+step*i*co)*10))
                centre = sh.Point(px*.1,pz*.1)
                if len(tree.query(centre,predicate='dwithin',distance=8.6)):
                    continue
                if any(math.hypot(px-u,pz-v)<153 for u,v,origin in occupied if origin!=(x,z)):
                    continue
                occupied.add((px,pz,(x,z)))
                stacks.append([px,pz,deg,int(rng.integers(1,5)),int(rng.integers(8))])
    print('cargo groups',len(stacks))
    write(ROOT/'src/coast/bay-yards.json',dict(gates=gates,stacks=stacks,
          basins=read(LINKS)['basins'],porticos=read(LINKS)['porticos'],
          boardwalk=boardwalk(read(root/'lines.json'))))


if __name__=='__main__':
    main(Path(sys.argv[1]))
