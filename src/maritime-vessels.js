import { Group, LOD, Mesh } from 'three';
import { MeshBatch, box, cylinder, litSurface, mix, prism, ringRect, signedArea } from './scenery-mesh.js';
import { pathTube } from './landmark-haicang.js';
import { createVesselLightController, vesselFixturePositions } from './vessel-navigation-lights.js';

// The root stays on the waterline. Forward is local -Z, starboard is +X.
export const vesselForward = Object.freeze([0,0,-1]);
export const vesselWaterline = 0;

const profiles = {
  cargo: [
    {length:146.5, beam:23.6, deck:5.8, draft:6.6, height:27.276, farAt:1450},
    {length:260.049, beam:32.25, deck:6.7, draft:12.62, height:36.0475, farAt:2100},
  ],
  passenger: [
    {length:30.26, beam:9, deck:1.63, draft:1.65, height:10.88, farAt:630},
    {length:30.26, beam:9, deck:1.63, draft:1.65, height:10.88, farAt:630},
  ],
  sailboat: [
    {length:8, beam:2.51, deck:.46, draft:1.49, height:10.61, farAt:255},
    {length:8, beam:2.51, deck:.46, draft:1.49, height:10.61, farAt:255},
  ],
};
for (const variants of Object.values(profiles)) {
  variants.forEach(Object.freeze);
  Object.freeze(variants);
}
export const vesselProfiles = Object.freeze(profiles);

const stations = {
  cargo: [[-.5,.012],[-.47,.47],[-.42,.78],[-.34,.98],[-.25,1],[.28,1],[.39,.96],[.475,.8],[.5,.58]],
  passenger: [[-.5,.012],[-.46,.46],[-.38,.76],[-.26,.97],[.14,1],[.40,.98],[.477,.87],[.5,.65]],
  sailboat: [[-.5,.012],[-.42,.39],[-.28,.73],[-.09,.96],[.13,1],[.34,.92],[.50,.68]],
};
const longContainers = ['#31566a','#a04d39','#bb8061','#7e8e80','#9d9b87','#344f59','#865844'];
const white = '#e8e7db', metal = '#bac7c5', rubber = '#303d3e', glass = '#425c66';

function ringAt(model, stations, width, length) {
  const half = model.beam*.5*width;
  const side = stations.map(([z,breadth])=>[breadth*half,z*model.length*length]);
  const ring = [...side.map(([x,z])=>[-x,z]),...side.toReversed()];
  return signedArea(ring)>0?ring:ring.reverse();
}

function cladding(batch, lower, upper, bottom, top, color) {
  for (let i=0;i<upper.length;i++) {
    const j=(i+1)%upper.length;
    const h0=typeof top==='function'?top(upper[i]):top;
    const h1=typeof top==='function'?top(upper[j]):top;
    const pt=([x,z],y)=>[x,y,z];
    batch.face([pt(lower[i],bottom),pt(upper[i],h0),pt(upper[j],h1),pt(lower[j],bottom)],color);
  }
}

function hull(batch,type,model,color,lowColor,near) {
  const contour=near?stations[type]:stations[type].filter((_,i,a)=>i===0 || i===a.length-1 || i%2===0);
  const rim=ringAt(model,contour,1,1);
  const water=ringAt(model,contour,.94,type==='sailboat'?.84:.982);
  const keel=ringAt(model,contour,type==='sailboat'?.32:.71,.92);
  const yKeel=type==='sailboat'?-.43:-model.draft;
  cladding(batch,keel,water,yKeel,0,lowColor);
  const sheer=([,z])=>model.deck+(type==='cargo'?1.10:type==='passenger'?.40:.32)*Math.max(0,-z/model.length-.24)*3.85;
  cladding(batch,water,rim,0,sheer,color);
  batch.top(rim.map(([x,z])=>[x,sheer([x,z]),z]),type==='cargo'?'#8f6657':white);
  batch.face(keel.map(([x,z])=>[x,yKeel,z]),lowColor);
}

function rails(batch,points,y) {
  pathTube(batch,points.map(([x,z])=>[x,y+.81,z]),.035,metal,4);
  for (const [i,[x,z]] of points.entries()) {
    if (i===points.length-1) break;
    const [ax,az]=points[i+1], steps=Math.ceil(Math.hypot(ax-x,az-z)/2.5);
    for (let j=0;j<steps;j++) cylinder(batch,mix(x,ax,j/steps),mix(z,az,j/steps),y,y+.81,.027,.027,metal,4);
  }
}

function cargo(batch,model,variant,near) {
  const {length,beam,deck}=model;
  const {fore, sides, anchorAft}=vesselFixturePositions({...model,type:'cargo'});
  cylinder(batch,0,fore[2],deck+.2,fore[1]-.10,.21,.09,metal,near?8:4);
  cylinder(batch,0,anchorAft[2],deck-.03,anchorAft[1]-.12,.14,.07,metal,near?6:4);
  for(const sign of [-1,1]) {
    const x=sides[0]*sign;
    box(batch,x-sign*.28,sides[2],.80,.42,deck+.24,deck+.39,metal,metal);
    cylinder(batch,x,sides[2],deck+.38,sides[1]-.10,.13,.10,metal,near?6:4);
  }
  hull(batch,'cargo',model,variant?'#343e47':'#264755','#8d503e',near);
  const bridge=length*.343, start=-length*.329, end=length*.245;
  const stackWidth=beam*.79;
  const bays=Math.round((end-start)/12.8), bayLength=(end-start)/bays;
  const columns=Math.floor(stackWidth/2.52), columnWidth=stackWidth/columns;
  for (let bay=0;bay<bays;bay++) {
    const z=start+(bay+.5)*bayLength;
    const tiers=bay<2?2:3+(bay%4===2?1:0);
    box(batch,0,z,stackWidth+.35,bayLength-.28,deck,deck+.48,'#685a53','#7e7768');
    if (!near) {
      for (const [i,side] of [-1,1].entries()) {
        const shade=longContainers[(bay*3+i+variant)%longContainers.length];
        box(batch,side*stackWidth*.25,z,stackWidth*.48,bayLength-.95,deck+.48,deck+.48+tiers*2.58,shade,shade);
      }
      continue;
    }
    for (let j=0;j<columns;j++) {
      const x=-stackWidth/2+(j+.5)*columnWidth;
      const count=Math.max(1,tiers-((j===0||j===columns-1)?1:0)+((bay+j)%7===3?1:0));
      for (let k=0;k<count;k++) {
        const color=longContainers[(bay*3+j+k+variant)%longContainers.length];
        const y=deck+.48+k*2.59;
        box(batch,x,z,columnWidth-.075,bayLength-.62,y,y+2.52,color,color,0);
      }
    }
  }
  const deckhouseWidth=beam*.70, depth=length*.104;
  const bridgeRoof=deck+beam*.68;
  box(batch,0,bridge,deckhouseWidth,depth,deck,bridgeRoof-2.2,white,white);
  box(batch,0,bridge-.45,beam*.94,depth*.66,bridgeRoof-2.2,bridgeRoof-.36,glass,glass,litSurface.ferryGlass);
  box(batch,0,bridge-.45,beam*.96,depth*.72,bridgeRoof-.36,bridgeRoof,white,metal);
  box(batch,beam*.16,bridge+depth*.6,beam*.28,depth*.39,deck,bridgeRoof+1.7,variant?'#af5541':'#526c6e',rubber);
  cylinder(batch,0,bridge,bridgeRoof,model.height,.23,.12,metal,near?8:4);
  if (!near) return;
  const bridgeBand=[[-.347,-.55],[.347,-.55],[.347,.55],[-.347,.55]];
  for(let d=1;d<=3;d++) prism(batch,bridgeBand.map(([x,z])=>[x*beam,z*depth+bridge]),deck+d*2.85,deck+d*2.85+.32,glass,null,litSurface.ferryGlass);
  box(batch,0,bridge,.43,beam*.15,bridgeRoof+beam*.17,bridgeRoof+beam*.188,metal,white,0,0,Math.PI/2);
  for (const x of [-beam*.18,beam*.18]) {
    cylinder(batch,x,-length*.43,deck+.5,deck+1.5,.6,.6,rubber,8);
    cylinder(batch,x,length*.465,deck,deck+1,.52,.52,rubber,8);
  }
  for (const x of [-beam*.42,beam*.42]) rails(batch,[[x,-length*.345],[x,-length*.20],[x,length*.20],[x,length*.31]],deck);
}

function cabin(batch,beam,fore,aft,low,high,wall,roof,style=0) {
  const r=beam*.5;
  const ring=[[-r*.85,aft],[-r,aft-.65],[-r,fore+1.8],[-r*.65,fore+.4],
    [0,fore],[r*.65,fore+.4],[r,fore+1.8],[r,aft-.65],[r*.85,aft]];
  prism(batch,ring,low,high,wall,roof,style);
}

function passenger(batch,model,variant,near) {
  const {beam,deck}=model, stripe=variant?'#33808c':'#a44d3e';
  hull(batch,'passenger',model,variant?'#3b6e77':'#684938','#8d574a',near);
  const stern=variant?6.8:5.7;
  cabin(batch,beam*.91,-11.54,13.2,deck-.04,2.48,white,null);
  cabin(batch,beam*.90,-11.42,12.99,2.48,4.02,glass,null,litSurface.ferryGlass);
  cabin(batch,beam*.94,-11.6,13.1,4.02,4.25,stripe,null);
  cabin(batch,beam*.97,-11.78,13.29,4.25,4.54,white,'#c7c9bb');
  cabin(batch,beam*.79,-10.55,stern,4.54,5.35,white,null);
  cabin(batch,beam*.78,-10.30,stern-.15,5.35,6.74,glass,null,litSurface.ferryGlass);
  cabin(batch,beam*.86,-10.09,stern+.28,6.74,7.02,white,'#d8dacf');
  const {sides}=vesselFixturePositions({...model,type:'passenger'});
  for(const side of [-1,1]) box(batch,sides[0]*side,sides[2],.38,.45,6.88,sides[1]-.07,metal,metal);
  box(batch,0,9.22,7.38,6.37,6.15,6.30,metal,'#d5d9cb');
  for (const x of [-1.4,1.4]) {
    cylinder(batch,x,3.7,7.02,7.81,.39,.35,stripe,near?10:6);
    cylinder(batch,x,3.7,7.81,8.04,.35,.34,rubber,near?10:6);
  }
  cylinder(batch,0,-8.62,7.02,model.height,.08,.06,metal,near?8:4);
  if (!near) return;
  for (const x of [-3.62,3.62]) {
    for (const z of [7.15,9.55,11.65]) cylinder(batch,x,z,4.53,6.18,.07,.07,metal,6);
    const sign=Math.sign(x);
    rails(batch,[[x,6.25],[x+.45*sign,9.05],[x+.26*sign,12.93],[x,13.12]],4.54);
    const y=3.42,z=8.65;
    const loop=Array.from({length:13},(_,i)=>{
      const a=i*Math.PI/6;
      return [x*1.12,y+.28*Math.sin(a),z+.28*Math.cos(a)];
    });
    pathTube(batch,loop,.047,'#c66a42',5);
  }
  rails(batch,[[-3.24,-9.4],[-2.3,-12.4],[0,-14.32],[2.3,-12.4],[3.24,-9.4]],deck+.23);
  box(batch,0,-8.62,1.85,.11,8.96,9.10,white,white);
  for(const z of [-7.8,-5.4,-3.0,-.6,1.8,4.2,6.6,9.0,11.4]) {
    for (const x of [-4.058,4.058]) box(batch,x,z,.075,.10,2.48,4.02,metal,metal);
  }
}

// Keep the leech, luff and belly readable from shore, over the bay and from behind.
function sail(batch,head,tack,clew,belly,baseColor,seamColor,near) {
  const elevations=near?Array.from({length:9},(_,i)=>i/8):[0,.125,.55,1];
  const across=near?4:2;
  const point=(v,u)=>{
    const l=tack.map((p,k)=>mix(p,head[k],v));
    const r=clew.map((p,k)=>mix(p,head[k],v));
    const p=l.map((q,k)=>mix(q,r[k],u));
    p[0]+=belly*Math.sin(Math.PI*u)*Math.sin(Math.PI*(v*.87+.09))*(1-v);
    return p;
  };
  for(let row=0;row<elevations.length-1;row++) for(let col=0;col<across;col++) {
    const u=col/across,v=elevations[row],ur=(col+1)/across,vt=elevations[row+1];
    const a=point(v,u),b=point(v,ur),c=point(vt,ur),d=point(vt,u);
    const tint=row===0?seamColor:baseColor;
    for (const tri of [[a,b,c],[a,c,d]]) {
      batch.face(tri,tint);
      batch.face(tri.toReversed(),tint);
    }
    if (near && row%2===1 && row<elevations.length-2) {
      pathTube(batch,[d,c],.007,'#d2d2cc',4);
    }
  }
}

function sailboat(batch,model,variant,near) {
  const tack=variant?-1:1, mastZ=-.72;
  hull(batch,'sailboat',model,variant?'#395460':'#dadfda','#265062',near);
  const keel=[[-.075,-.6],[.075,-.6],[.07,.10],[-.07,.10]];
  prism(batch,keel,-model.draft,-.31,'#535a61',null);
  box(batch,0,-.13,1.30,1.62,.46,.77,white,white);
  box(batch,0,1.59,1.32,2.44,.46,.495,'#3f5259','#738483');
  cylinder(batch,0,mastZ,.46,model.height,.043,.027,metal,near?8:5);
  sail(batch,[0,10.42,mastZ],[0,1.36,mastZ],[tack*1.23,1.49,2.85],tack*.84,'#ecebe0','#bdcbc8',near);
  sail(batch,[0,9.33,mastZ],[0,.85,-3.61],[tack*.87,1.13,.15],tack*.68,'#e1e3d9',variant?'#3e7580':'#b67657',near);
  if (!near) return;
  pathTube(batch,[[0,1.29,mastZ],[tack*1.26,1.43,2.93]],.041,metal,6);
  pathTube(batch,[[0,.85,-3.61],[0,9.38,mastZ]],.013,metal,5);
  for(const x of [-1.04,1.04]) pathTube(batch,[[x,.52,.11],[x*.74,5.12,-.53],[0,9.44,mastZ]],.012,metal,5);
  pathTube(batch,[[0,.55,3.87],[0,10.57,mastZ]],.012,metal,5);
  box(batch,0,3.64,.09,.70,.49,.55,metal,metal);
  for (const x of [-.88,.88]) cylinder(batch,x,.79,.50,.66,.11,.1,rubber,8);
}

const builders={cargo,passenger,sailboat};
const validDetail=(detail)=>['auto','near','far'].includes(detail);
const factories=new WeakMap();

// One factory per scene material. Ships own their transforms while identical
// type/variant/LOD combinations share buffers. Material ownership stays with the caller.
export function createVesselFactory(material) {
  const existing=factories.get(material);
  if (existing) return existing;
  const geometryCache = new Map(), levels = new WeakMap();
  function geometry(type,variant,near) {
    const key=[type,variant,near].join('/');
    if (!geometryCache.has(key)) {
      const batch=new MeshBatch();
      builders[type](batch,vesselProfiles[type][variant],variant,near);
      const mesh=batch.finish(new Group(),material,key);
      geometryCache.set(key,mesh.geometry);
    }
    return geometryCache.get(key);
  }
  function setDetail(ship, detail='auto') {
    const lod=levels.get(ship);
    if(!lod || !validDetail(detail)) throw new RangeError('Unknown vessel or detail mode');
    lod.autoUpdate=detail==='auto';
    lod.levels[0].object.visible=detail!=='far';
    lod.levels[1].object.visible=detail==='far';
  }
  function create(type,{variant=0,lod:detail='auto'}={}) {
    const model=vesselProfiles[type]?.[variant];
    if (!model || !validDetail(detail)) throw new RangeError('Unknown vessel type, variant or detail mode');
    const root=new Group(), lod=new LOD();
    root.name='Vessel · '+type;
    root.userData.vessel={type,variant,...model};
    for (const near of [true,false]) {
      const mesh=new Mesh(geometry(type,variant,near),material);
      mesh.name=type+(near?' · near':' · far');
      lod.addLevel(mesh,near?0:model.farAt,near?0:.12);
    }
    levels.set(root,lod);
    root.add(lod);
    setDetail(root,detail);
    return root;
  }
  const factory={create,setDetail,setLighting:createVesselLightController()};
  factories.set(material,factory);
  return factory;
}
