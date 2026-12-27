"""Replace the internal loop and walks at Future Coast in bay cell 2,2."""
import numpy as np
import shapely as sh

from bay_survey import ROOT, parts, read

PLAN = read(ROOT/'tools/data/bay-approach/future-coast.json')
STREET = sh.Polygon(PLAN['streetCut'])
GARDEN = sh.Polygon(PLAN['pathCut'])


def ribbons(name):
    return sh.union_all([sh.LineString(line).buffer(width/2,quad_segs=4)
                         for width,line in PLAN[name]])


def trim(mesh, window, surface):
    # Split only triangles touching the boundary. All remaining streets
    # still use their original vertices, heights and index order.
    xyz,idx = mesh
    faces = np.asarray(idx).reshape(-1,3)
    shapes = sh.polygons(np.asarray(xyz)[:,[0,2]][faces]*.001)
    hit = sh.intersects(shapes,window)
    outside = sh.union_all(shapes[hit]).difference(window)
    kept,inv = np.unique(faces[~hit],return_inverse=True)
    xyz[:] = np.asarray(xyz)[kept].tolist()
    idx[:] = inv.reshape(-1).tolist()
    append(mesh,surface(outside))


def append(mesh, extension):
    xyz,idx = mesh
    vertices,faces = extension
    offset = len(xyz)
    xyz.extend(vertices)
    idx.extend(offset+i for i in faces)
    return [len(vertices),len(faces)]


def replace(layers, previous, surface, houses):
    # The cuts stay fixed between revisions. A rerun strips the three
    # courtyard suffixes before remeshing, without recutting the join.
    for n,window in enumerate([STREET,STREET,GARDEN]):
        if previous:
            a,b = previous[n]
            assert a and b
            del layers[n][0][-a:]
            del layers[n][1][-b:]
        else:
            trim(layers[n],window,surface)

    road = ribbons('streets')
    kerb = road.buffer(.52,quad_segs=3).difference(road)
    additions = [append(layers[n],surface(g.intersection(STREET))) for n,g in enumerate([road,kerb])]
    near = []
    for xyz,idx in layers[:2]:
        triangles = sh.polygons(np.asarray(xyz)[:,[0,2]][np.asarray(idx).reshape(-1,3)]*.001)
        near.extend(triangles[sh.intersects(triangles,GARDEN)])
    boundary = sh.union_all(near)
    # Shortcuts at the turning circle share one surface with the forecourt.
    runs = ribbons('paths').union(sh.Polygon(PLAN['square'])).intersection(GARDEN)
    occupied = houses.intersection(GARDEN.buffer(3))
    runs = runs.difference(occupied.buffer(.72,quad_segs=2))
    runs = runs.buffer(-.85,quad_segs=3).buffer(.85,quad_segs=3).simplify(.055)
    clear = runs.difference(boundary.buffer(.006,quad_segs=2))
    linked = [p for p in parts(clear) if p.area>10 and p.distance(boundary)<.012]
    paths = sh.union_all(linked)
    print('Future Coast',len(linked),'parts',round(paths.area,2),'m²')
    additions.append(append(layers[2],surface(paths)))
    return additions


def infill(occupied, roads, planted):
    # Separate seed so varying the pocket gardens cannot shuffle the
    # older tree samples. Keep crowns off walls and stems out of alleys.
    rng = np.random.default_rng(601)
    x,z = np.mgrid[-9410:-9020:6,1862:2340:6].reshape(2,-1)
    points = np.column_stack((x,z))+rng.integers(-2,3,(len(x),2))
    pocket = GARDEN.buffer(-3)
    clear = pocket.difference(occupied.intersection(GARDEN.buffer(6)).buffer(2.75))
    clear = clear.difference(roads.intersection(GARDEN.buffer(6)).buffer(2.2))
    existing = sh.points(planted[:,:2])
    clear = clear.difference(sh.union_all(sh.buffer(existing[sh.dwithin(existing,GARDEN,6)],5.4)))
    points = points[sh.contains_xy(clear,*points.T)]
    size = rng.integers(40,57,len(points))+256*rng.integers(0,4,len(points))
    print('Future Coast garden trees',len(points))
    return np.column_stack([points,size])
