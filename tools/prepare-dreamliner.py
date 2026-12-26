"""Build the offline 787-9 exterior and sound bank. Needs Assimp, NumPy and Pillow."""

import argparse
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import struct
import subprocess
import tarfile
import urllib.request
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

from dreamliner_paint import apply_livery

REV = "02626b5b659d89b9399943ee167bbb0b46f0c871"
UPSTREAM = f"https://raw.githubusercontent.com/IskenderWang/787-family/{REV}/"
OUTPUT = Path(__file__).resolve().parents[1] / "public/aircraft/787"
SOUNDS = ("turbine", "jet", "whine", "reverser", "roll", "rumble", "touchdown")
MODEL_FILES = ["Models/"+s for s in ("787-9.ac", "787-9.blend", "GEnx.ac", "787-9.png", "GEnx.png",
               "landing-gears.png", "wings.png", "787-9-GEnx.xml", "animation-common.xml", "GEnx.xml",
               "Paintkit/787-9.xcf")]
FILES = ["LICENSE", "Authors.md", *MODEL_FILES, *("Sounds/"+s+".wav" for s in SOUNDS)]


class Glb:
    def __init__(self):
        self.doc = {"asset":{"version":"2.0","generator":"鹭岛飞行 · FlightGear 787-family exterior"},
                    "scene":0,"scenes":[{"nodes":[]}],"nodes":[],"meshes":[],"materials":[],
                    "textures":[],"images":[],"accessors":[],"bufferViews":[],"buffers":[]}
        self.bin = bytearray()

    def accessor(self, values, kind):
        arr = np.ascontiguousarray(values)
        self.bin.extend(b"\0" * (-len(self.bin) % 4))
        views, accessors = self.doc["bufferViews"], self.doc["accessors"]
        views.append({"buffer":0, "byteOffset":len(self.bin), "byteLength":arr.nbytes})
        self.bin.extend(arr.tobytes())
        component = {"B":5121, "f":5126, "H":5123, "I":5125}[arr.dtype.char]
        a = {"bufferView":len(views)-1,"componentType":component,"type":kind,"count":len(arr)}
        if component == 5121:
            a["normalized"] = True
        if kind == "VEC3":
            a.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        accessors.append(a)
        return len(accessors)-1

    def material(self, name, color, roughness, metalness, image=None, emission=None):
        pbr = {"baseColorFactor":[*color,1],"roughnessFactor":roughness,"metallicFactor":metalness}
        if image:
            i = len(self.doc["images"])
            self.doc["images"].append({"uri":image})
            self.doc["textures"].append({"source":i})
            pbr["baseColorTexture"] = {"index":i}
        mat = {"name":name,"pbrMetallicRoughness":pbr, "doubleSided":False}
        if emission:
            mat["emissiveFactor"] = emission
        self.doc["materials"].append(mat)
        return len(self.doc["materials"])-1

    def write(self, path):
        self.bin.extend(b"\0" * (-len(self.bin) % 4))
        self.doc["buffers"] = [{"byteLength":len(self.bin)}]
        blob = json.dumps(self.doc, separators=(",",":")).encode()
        blob += b" " * (-len(blob) % 4)
        path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28+len(blob)+len(self.bin)) +
                         struct.pack("<I4s", len(blob), b"JSON") + blob +
                         struct.pack("<I4s", len(self.bin), b"BIN\0") + self.bin)


def download(cache, name):
    path = cache / name
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        with urllib.request.urlopen(UPSTREAM+name, timeout=60) as response:
            path.write_bytes(response.read())


def import_meshes(cache, file):
    temp = cache / (Path(file).stem + ".assjson")
    subprocess.run(["assimp", "export", str(cache/"Models"/file), str(temp), "-fassjson", "-tri", "-gsn", "-jiv"],
                   check=True, stdout=subprocess.DEVNULL)
    data = json.loads(temp.read_text())
    def descend(node, parents):
        name = node["name"]
        for i in node.get("meshes", []):
            item = data["meshes"][i]
            props = {p["key"]:p["value"] for p in data["materials"][item["materialindex"]]["properties"]}
            xyz = np.array(item["vertices"]).reshape(-1,3)
            normals = np.array(item["normals"]).reshape(-1,3)
            uv = np.array(item["texturecoords"][0]).reshape(-1,2) if "texturecoords" in item else np.zeros((len(xyz),2))
            uv[:,1] = 1-uv[:,1]
            yield (name, parents, props.get("$tex.file", ""), xyz, normals, uv, np.array(item["faces"], np.uint32))
        for child in node.get("children", []):
            yield from descend(child, [*parents,name])
    return list(descend(data["rootnode"], []))


def fg_vector(xml, unit):
    return np.array([float(xml.findtext(k+unit, 0)) for k in ("y","z","x")])


def rotations(cache, prop, family):
    result = {}
    for file in ("animation-common.xml", "787-9-GEnx.xml"):
        for a in ET.parse(cache/"Models"/file).findall(".//animation"):
            if a.findtext("type") != "rotate" or prop not in (a.findtext("property") or ""):
                continue
            axis, center = a.find("axis"), a.find("center")
            if axis is None:
                continue
            if axis.find("x1-m") is not None:
                p = fg_vector(axis, "1-m")
                direction = fg_vector(axis, "2-m")-p
            else:
                p = np.zeros(3) if center is None else fg_vector(center, "-m")
                direction = fg_vector(axis, "")
            norm = np.linalg.norm(direction)
            if norm < 1e-8:
                continue
            keys = [[float(e.findtext("ind")),float(e.findtext("dep"))] for e in a.findall("interpolation/entry")]
            if not keys:
                keys = [[0,0],[1,float(a.findtext("factor",0))]]
            for n in a.findall("object-name"):
                if family(n.text):
                    result[n.text] = (p, direction/norm, keys)
    return result


def basis(v):
    return np.column_stack((-v[:,2], v[:,1], v[:,0]))


def rotate(points, axis, degrees):
    a = np.deg2rad(degrees)
    return points*np.cos(a) + np.cross(axis,points)*np.sin(a) + np.outer(points@axis,axis)*(1-np.cos(a))


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def glazing_seal(xyz, normal, faces):
    """Weld the texture seams, then sweep a raised seal along the four pane edges."""
    points, weld = np.unique(xyz.round(5), axis=0, return_inverse=True)
    weld = weld.ravel()
    up = np.zeros_like(points)
    np.add.at(up, weld, normal)
    up = unit(up)
    edges = {(a,b) for tri in weld[faces] for a,b in zip(tri, np.roll(tri,-1))}
    border = {a:b for a,b in sorted(edges) if (b,a) not in edges}
    index = {a:i for i,a in enumerate(border)}
    start = np.array(list(border))
    end = np.array(list(border.values()))
    along = unit(points[end]-points[start])
    tangent = np.zeros_like(points)
    tangent[start] = along
    tangent[end] += along
    across = unit(np.cross(tangent, up))[start]
    out = up[start]
    sections = [
        (-.016, -.004, -1.), (-.012, .011, -.6),
        (.010, .012, .6), (.017, -.003, 1.),
    ]
    rings = [points[start] + w*across + h*out for w,h,_ in sections]
    normals = [unit(out+tilt*across) for _,_,tilt in sections]
    indices = []
    for i in range(len(sections)-1):
        for a,b in border.items():
            x, y = i*len(border)+index[a], i*len(border)+index[b]
            indices.extend(((x,x+len(border),y), (y,x+len(border),y+len(border))))
    pos = np.vstack(rings)
    return pos, np.vstack(normals), np.zeros((len(pos),2)), np.array(indices), {}


def fan_frame(engines, world, scale):
    # The source gets three different scale factors to match the airframe.
    # Undo the transverse stretch at each inlet so the rotor stays circular
    # as it spins. GE specifies a 111.1 inch fan on the GEnx-1B.
    frames = []
    for name, _, _, pos, *_ in engines:
        if name in ("eng1fan", "eng2fan"):
            xyz = world(basis(pos))
            center = (xyz.min(0)+xyz.max(0))/2
            radius = np.linalg.norm((xyz-center)[:,:2]/scale[:2],axis=1).max()
            factors = (111.1*.0254/2)/(radius*scale[:2])
            frames.append((center, factors))
    return frames


def round_inlet(xyz, normal, frames):
    for center, factors in frames:
        delta = xyz[:,:2]-center[:2]
        r = np.linalg.norm(delta, axis=1)
        # Blend back into the untouched outer cowl and pylon.
        blend = np.clip((1.79-r)/.3,0,1)*np.clip((center[2]+1.5-xyz[:,2])/.9,0,1)
        correction = 1 + blend[:,None]*(factors-1)
        xyz[:,:2] += delta*(correction-1)
        normal[:,:2] /= correction
    return unit(normal)


def duct_colors(xyz, frames):
    # Baked occlusion inside the fan case and stators. Keep the paint on
    # the outside and the spinner itself independent of the inlet shadow.
    shade = np.ones(len(xyz))
    for center, _ in frames:
        radius = np.linalg.norm(xyz[:,:2]-center[:2],axis=1)
        depth = xyz[:,2]-center[2]
        shade -= .96*np.clip((1.57-radius)/.14,0,1)*np.clip((depth+.82)/1.0,0,1)*np.clip(4-depth,0,1)
    return np.repeat(shade[:,None],3,axis=1)



def duct(rings):
    """Stitch successive circular sections. Winding is also used by the APU lip."""
    count = len(rings[0])
    faces = []
    for j in range(len(rings)-1):
        for i in range(count):
            a, b = j*count+i, j*count+(i+1)%count
            faces.extend(((a, b, a+count), (a+count, b, b+count)))
    xyz = np.vstack(rings)
    faces = np.array(faces)
    a,b,c = xyz[faces].transpose(1,0,2)
    normals = np.zeros_like(xyz)
    for column in faces.T:
        np.add.at(normals, column, unit(np.cross(b-a,c-a)))
    return xyz, unit(normals), np.zeros((len(xyz),2)), faces, {}


def exhaust(rim):
    """Return the metal edge into a recessed, dark APU outlet."""
    center = (rim.min(0)+rim.max(0))/2
    angle = np.arctan2(rim[:,1]-center[1], rim[:,0]-center[0])
    offsets = rim[np.argsort(angle)]-center

    def ring(scale, depth):
        return center + offsets*scale + [0,0,depth]

    return (duct([ring(1,0), ring(.981,.014), ring(.896,.014), ring(.874,-.026)]),
            duct([ring(.874,-.026), ring(.84,-.26), ring(.001,-.31)]))


def outlet_guide(center):
    # Shadowed annular bypass behind the stator row. The rotor remains open.
    theta = np.arange(64)*np.pi/32
    circle = np.column_stack((np.cos(theta),np.sin(theta),np.zeros_like(theta)))
    return duct([center+circle*r+[0,0,z] for r,z in [(.57,1.41),(1.25,1.45),(1.44,1.32)]])


def flap_tracks(xyz, flex, movement):
    """Paired rails between the fixed wing and the moving flap-track fairing."""
    front = xyz[:,2].argsort()[:5]
    anchor = xyz[front].mean(0)
    pieces = []
    for side in (-1,1):
        for k in range(4):
            section = [(-.04,-.08),(.04,-.08),(.04,.08),(-.04,.08)]
            a,b = section[k],section[(k+1)%4]
            pieces.extend([[x+.10*side,y,z] for (x,y),z in
                           [(a,-.31),(b,-.31),(b,.24),(a,.24)]])
    points = np.array(pieces)+anchor
    faces = np.array([[i,i+1,i+2,i,i+2,i+3] for i in range(0,len(points),4)]).reshape(-1,3)
    def normals(p):
        a,b,c = p[faces[::2]].transpose(1,0,2)
        return unit(np.cross(b-a,c-a)).repeat(4,axis=0)
    n = normals(points)
    travel = np.zeros_like(points)
    travel[points[:,2] > anchor[2]] = movement[front].mean(0)
    targets = {"flex":(np.tile(flex[front].mean(0),(len(points),1)),np.zeros_like(n)),
               "flaps":(travel,normals(points+travel)-n)}
    return points, n, np.zeros((len(points),2)), faces, targets



def build(cache, fonts):
    body = import_meshes(cache,"787-9.ac")
    engines = import_meshes(cache,"GEnx.ac")
    # Omit alternate emissive skins and hidden rows of internal compressor blades.
    # The visible first-stage blades, stators, spinners, exhaust and cascade stay.
    skip = {"windows-bright","windows-dim","winglts","wings_lightmap","lhfans","rhfans","wing"}
    # FlightGear switches to these opaque disks at speed. They are mutually
    # exclusive with the 18 swept blades and spiral spinner (GEnx.xml).
    skip.update(("eng1fan1", "eng2fan1"))
    extents = {name:basis(pos) for name, _, _, pos, *_ in body}
    nose = extents["fuselage"][:,2].min()
    tail = max(extents[k][:,2].max() for k in ("lstab","lhelevator","rudder"))
    bottom = extents["LeftWheelBack"][:,1].min()
    top = max(extents[k][:,1].max() for k in ("fin","rudder"))
    halfspan = abs(extents["lwingc"][:,0]).max()
    scale = np.array([30.06/halfspan,17.02/(top-bottom),62.81/(tail-nose)])
    offset = np.array([0,-5.36-bottom*scale[1],-(tail+nose)*scale[2]/2])
    def world(p):
        return p*scale+offset
    frames = fan_frame(engines, world, scale)
    flap_poses = rotations(cache,"flap-pos-norm",lambda n:True)
    spoiler_poses = rotations(cache,"speedbrake-pos-norm",lambda n:True)
    gear_poses = rotations(cache,"position-norm",lambda n:"door" in n or n in ("LeftGear","RightGear","NoseGear"))

    glb = Glb()
    mats = {
        "skin":glb.material("Porcelain paint",(1,1,1),.33,.13,"xiamenair.jpg"),
        "engine":glb.material("GEnx nacelle",(1,1,1),.31,.22,"genx.jpg"),
        "gear":glb.material("Tires, hubs and oleos",(.89,.91,.94),.57,.18,"undercarriage.png"),
        "detail":glb.material("Flap tracks",(1,1,1),.43,.21,"wing-hardware.jpg"),
        "metal":glb.material("Machined aluminium",(.61,.69,.75),.25,.78),
        "paint":glb.material("Antenna fairing",(.88,.93,.97),.31,.15),
        "glass":glb.material("Flight deck glazing",(.014,.022,.037),.118,.34),
        "black":glb.material("Wiper and seals",(.019,.024,.03),.48,.19),
        "red":glb.material("Port navigation",(.75,.025,.012),.24,.16,emission=[1,.025,.008]),
        "green":glb.material("Starboard navigation",(.012,.57,.20),.24,.16,emission=[.01,1,.34]),
        "beacon":glb.material("Anti-collision",(.49,.012,.008),.25,.14,emission=[1,.012,.006]),
        "lamp":glb.material("Landing lamps",(.80,.84,.88),.20,.38,emission=[1,.90,.71]),
    }
    nodes, groups, paint_parts = {}, defaultdict(list), []
    def group(name, center=None, parent=None, **extras):
        if name not in nodes:
            nodes[name] = (np.zeros(3) if center is None else center, parent, extras)
        return name
    structure = group("Airframe")
    wing = group("Wings", kind="wing")
    def hinged(name, pose, **extras):
        pivot, axis, stops = pose
        return group(name, world(pivot), kind="hinge", axis=axis.tolist(), stops=stops, **extras)

    for center, _ in frames:
        groups[(structure, "black")].append(outlet_guide(center))
    for dataset, is_engine in [(body,False),(engines,True)]:
        for name, parents, texture, pos, normal, uv, faces in dataset:
            if name in skip:
                continue
            xyz = world(basis(pos))
            normal = basis(normal)/scale
            normal /= np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-10)
            if is_engine:
                normal = round_inlet(xyz, normal, frames)
            if name == "chrome":
                lip, bore = exhaust(xyz[xyz[:,2] == xyz[:,2].max()])
                groups[(structure,"metal")].append(lip)
                groups[(structure,"black")].append(bore)
            if name == "Window":
                groups[(structure, "black")].append(glazing_seal(xyz, normal, faces))
            key = structure
            mat = {"787-9.png":"skin", "GEnx.png":"engine", "landing-gears.png":"gear",
                   "wings.png":"detail","787-10.png":"paint","Window.png":"glass","BOE-8.png":"black"}.get(texture,"metal")
            if name in ("lhnavlite","rhnavlite"):
                mat = "red" if name[0]=="l" else "green"
            if name in ("lbeaconlenz","ubeaconlenz"):
                mat = "beacon"
            if name in ("llandlt","rlandlt","lhturnofflt","rhturnofflt"):
                mat = "lamp"
            if is_engine and name == "front":
                mat = "metal"
            targets = {}
            leg = next((p for p in parents if p in ("LeftGear","RightGear","NoseGear")),None)
            if leg:
                key = hinged(leg,gear_poses[leg], leg=leg)
                if leg == "NoseGear":
                    # The source nose strut is unloaded. Match all three wheel contact planes.
                    xyz[:,1] += (bottom-extents["NoseWheel"][:,1].min())*scale[1]
                if leg != "NoseGear" and ("Wheel" in name or "BaseRod" in name):
                    front = extents[leg.replace("Gear","WheelFront")]
                    back = extents[leg.replace("Gear","WheelBack")]
                    pivot = world((front.max(0)+front.min(0)+back.max(0)+back.min(0))*.25)
                    key = group(leg+"Truck",pivot,leg,kind="truck")
                if "Wheel" in name:
                    center = (xyz.min(0)+xyz.max(0))*.5
                    key = group(name,center,key,kind="wheel",radius=float(np.ptp(xyz[:,1])/2))
            elif "door" in name and name in gear_poses:
                key = hinged(name,gear_poses[name])
            elif is_engine and name.startswith(("eng1fan","eng2fan")):
                prefix = name[:7]
                if name == prefix:
                    center = (xyz.min(0)+xyz.max(0))*.5
                    group(prefix,center,kind="fan")
                key = prefix
            elif is_engine and name in ("lhreverser","rhreverser"):
                key = group(name, kind="reverse")
            elif not is_engine and (name in flap_poses or name in spoiler_poses or
                    (np.abs(xyz[:,0]).max()>5.5 and xyz[:,2].max()<16 and name != "gearbay")):
                key = wing
                amp = np.clip((np.abs(xyz[:,0])-3.0)/27.06,0,1)
                delta = np.zeros_like(xyz)
                delta[:,1] = 2.16*amp**1.88
                slope = np.sign(xyz[:,0])*(2.16*1.88/27.06)*amp**.88
                flex_normal = normal.copy()
                flex_normal[:,0] -= slope*normal[:,1]
                flex_normal /= np.maximum(np.linalg.norm(flex_normal,axis=1,keepdims=True),1e-10)
                targets["flex"] = (delta, flex_normal-normal)
                for label, poses in [("flaps",flap_poses),("spoilers",spoiler_poses)]:
                    if name not in poses:
                        continue
                    hinge, axis, keys = poses[name]
                    angle = keys[-1][1]* (.78 if label=="flaps" else 1)
                    rel = xyz-world(hinge)
                    move = rotate(rel,axis,angle)-rel
                    if label=="flaps" and ("flap" in name or "fairing" in name):
                        move += [0,-.15,.57]
                    if "slat" in name:
                        move += [0,-.12,-.32]
                    targets[label] = (move,rotate(normal,axis,angle)-normal)
                if name.endswith("fairing") and name in flap_poses:
                    groups[(wing,"metal")].append(flap_tracks(xyz, delta, targets["flaps"][0]))
            if not is_engine and mat=="skin" and (name.startswith("fuselage") or name in
                    {"lwinga","lwingb","rwinga","rwingb","fin","rudder","bodyfairing","aftcargodoor","bulkcargodoor","fwdcargodoor","cac","gearbay"} or
                    name.endswith(("gearibdoor", "nosedoor"))):
                paint_parts.append((name,xyz,uv,faces))
            groups[(key,mat)].append((xyz-nodes[key][0],normal,uv,faces,targets))

    for name, (center, parent, extras) in nodes.items():
        node = {"name":name, "translation":(center-(nodes[parent][0] if parent else 0)).tolist(), "extras":extras}
        glb.doc["nodes"].append(node)
    node_ids = {k:i for i,k in enumerate(nodes)}
    for name, (_, parent, _) in nodes.items():
        obj = glb.doc["nodes"][node_ids[parent]] if parent else glb.doc["scenes"][0]
        obj.setdefault("children" if parent else "nodes", []).append(node_ids[name])
    triangles = 0
    for (key, mat), pieces in groups.items():
        node = glb.doc["nodes"][node_ids[key]]
        if "mesh" not in node:
            node["mesh"] = len(glb.doc["meshes"])
            glb.doc["meshes"].append({"name":key, "primitives":[]})
        mesh = glb.doc["meshes"][node["mesh"]]
        def attribute(arrays, fmt):
            return glb.accessor(np.vstack(arrays).astype("<f4"),fmt)
        attrs = {field:attribute([p[i] for p in pieces], fmt) for i,field,fmt in
                 [(0,"POSITION","VEC3"),(1,"NORMAL","VEC3"),(2,"TEXCOORD_0","VEC2")]}
        if key == structure and mat == "engine":
            colors = duct_colors(np.vstack([p[0] for p in pieces]), frames)
            rgba = np.column_stack((colors, np.ones(len(colors))))
            attrs["COLOR_0"] = glb.accessor(np.rint(rgba*255).astype("u1"), "VEC4")
        offsets = np.cumsum([0]+[len(p[0]) for p in pieces[:-1]])
        indices = np.concatenate([p[3].ravel()+base for p,base in zip(pieces,offsets)])
        triangles += len(indices)//3
        idx = glb.accessor(indices.astype("<u2" if indices.max()<65536 else "<u4"),"SCALAR")
        primitive = {"attributes":attrs,"material":mats[mat],"indices":idx}
        if key == wing:
            labels = ["flex","flaps","spoilers"]
            mesh.update(weights=[0,0,0],extras={"targetNames":labels})
            primitive["targets"] = [{field:attribute([p[4][label][i] if label in p[4] else
                                      np.zeros_like(p[0]) for p in pieces],"VEC3")
                                      for i,field in enumerate(("POSITION","NORMAL"))} for label in labels]
        mesh["primitives"].append(primitive)
    apply_livery(paint_parts, cache/"Models/787-9.png", OUTPUT/"xiamenair.jpg", fonts)
    for source, target, limit in [("GEnx.png","genx.jpg",2048),("wings.png","wing-hardware.jpg",1024),
                                   ("landing-gears.png","undercarriage.png",512)]:
        im = Image.open(cache/"Models"/source).convert("RGB")
        im.thumbnail((limit,limit),Image.Resampling.LANCZOS)
        # PNG encoders can emit different bytes for the same landing gear.
        if target.endswith(".png") and (OUTPUT/target).exists():
            with Image.open(OUTPUT/target) as current:
                if current.mode == im.mode and current.size == im.size and current.tobytes() == im.tobytes():
                    continue
        im.save(OUTPUT/target,quality=94,subsampling=0,optimize=True)
    glb.write(OUTPUT/"dreamliner.glb")
    print(f"{triangles:,} exterior triangles; {len(groups)} primitives")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--fonts", type=Path, default=Path("/System/Library/Fonts/Supplemental"))
    parser.add_argument("--exterior-only", action="store_true",
                        help="Rebuild the GLB and XiamenAir paint offline from the unpacked source archive")
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if not args.exterior_only:
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(lambda f:download(args.cache,f), FILES))
    build(args.cache, args.fonts)
    if not args.exterior_only:
        sound_dir = OUTPUT/"sounds"
        sound_dir.mkdir(exist_ok=True)
        for name in SOUNDS:
            shutil.copyfile(args.cache/"Sounds"/(name+".wav"),sound_dir/(name+".wav"))
    for name in ("LICENSE","Authors.md"):
        shutil.copyfile(args.cache/name,OUTPUT/name)
    # The editable source and exact conversion scripts are available with the build.
    # These files are never fetched during a flight.
    with tarfile.open(OUTPUT/"model-source.tar.xz","w:xz",preset=4) as archive:
        for name in ["LICENSE","Authors.md",*MODEL_FILES]:
            archive.add(args.cache/name,arcname=name)
        for name in ("prepare-dreamliner.py","dreamliner_paint.py","prepare-airline-liveries.py",
                     "prepare-traffic-paint.py"):
            archive.add(Path(__file__).with_name(name),arcname="tools/"+name)
