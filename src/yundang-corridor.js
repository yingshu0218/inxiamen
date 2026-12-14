import { cylinder, litSurface, prism } from './scenery-mesh.js';
import { foundation, groundPaving, localFrame, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { ribbon } from './measured-path.js';
import { academyAngle, academyCentre, theatreCentre, waterfrontWalks } from './yundang-corridor-layout.js';

const terrain = (geo,x,z) => Math.max(.9,geo.roadTerrainAt(x,z),geo.heightAt(x,z));

function paving(batch,geo,walk) {
  const rows=walk.line.sections(5), half=walk.width/2;
  const timber=walk.bridge || walk.id.startsWith('south-');
  const bankHeight=(x,z) => Math.max(walk.id==='guide-bank' ? 1.62 : 1.12,terrain(geo,x,z)+.23);
  const [a,b]=[walk.points[0],walk.points.at(-1)];
  const lo=bankHeight(...a),hi=bankHeight(...b);
  const height=walk.bridge ? (_x,_z,s) => {
    const t=s/walk.line.length;
    return lo+(hi-lo)*t+1.05*Math.sin(Math.PI*t);
  } : (x,z,s) => {
    const target=bankHeight(x,z);
    if(walk.id!=='guide-bank' || s>9) return target;
    const start=Math.max(1.3,geo.heightAt(...a)+.24);
    return start+(target-start)*s/9;
  };
  const tint=timber ? '#af957b' : walk.id==='west-park' ? '#9f7361' : '#c4b6a2';
  ribbon(batch,rows,-half,half,height,tint,timber ? 0 : 17);
  // Vertical edges reach below the water even where a bank is narrower than a DEM cell.
  const outerSide=walk.id.startsWith('south-') || walk.id==='academy-loop' ? -1 : 1;
  const edges=walk.bridge ? [-1,1] : [outerSide];
  for (const side of edges) {
    const edge=rows.map(row=>{
      const x=row.x+row.rx*half*side,z=row.z+row.rz*half*side;
      return [x,height(x,z,row.s),z];
    });
    for (let i=1;i<edge.length;i++) {
      const p=edge[i-1],q=edge[i];
      const bottom=t=>[t[0],walk.bridge ? t[1]-.51 : -.45,t[2]];
      const face=[bottom(p),p,q,bottom(q)];
      batch.face(side===1 ? face.toReversed() : face,walk.bridge ? '#73695f' : '#9d9a88');
    }
    // Near the south bridge the rebuilt waterfront walk carries a steel waterside rail.
    // Leave the perpendicular bridge landing clear for pedestrians.
    const rail=walk.bridge ? edge : edge.filter((_,i)=>walk.id==='south-west' ?
      rows[i].s>walk.line.length-85 && rows[i].s<walk.line.length-3 :
      walk.id==='south-east' && rows[i].s>3 && rows[i].s<87);
    if (rail.length<2) continue;
    const handrail=h=>rail.map(([x,y,z])=>[x,y+h,z]);
    pathTube(batch,handrail(1.12),.085,'#b5b4a8',5);
    pathTube(batch,handrail(.52),.05,'#9e9e91',4);
    for (const [x,y,z] of rail) cylinder(batch,x,z,y,y+1.12,.083,.083,'#98998e',5);
  }
  if (walk.bridge) {
    for (const t of [.24,.5,.76]) {
      const s=t*walk.line.length,p=walk.line.sample(s);
      for (const side of [-1,1]) {
        const x=p.x-side*p.uz*(half-.4),z=p.z+side*p.ux*(half-.4);
        cylinder(batch,x,z,-1.5,height(x,z,s)-.5,.28,.28,'#96978b',7);
      }
    }
  }
}

function theatre(batch,geo,obstacles) {
  const xy=localFrame(theatreCentre), level=terrain(geo,...theatreCentre)+.34;
  const arc=(r,a,y)=>up(xy(r*Math.cos(a),r*Math.sin(a)),y);
  function sector(r0,r1,a0,a1,y0,y1,color) {
    const steps=Math.ceil((a1-a0)*r1/3);
    for(let i=0;i<steps;i++) {
      const a=a0+(a1-a0)*i/steps,b=a0+(a1-a0)*(i+1)/steps;
      batch.top([arc(r0,a,y0),arc(r1,a,y1),arc(r1,b,y1),arc(r0,b,y0)],color,17);
    }
  }
  // The circular paved floor opens to the west. Three raked fans and two radial aisles face it.
  let radius=.05;
  for(const [outer,tint] of [[3,'#ae795f'],[5.3,'#d5bfa3'],[8.4,'#af8067'],[12.8,'#d7c5ac'],[16,'#b07d61'],[22,'#ddcbb3']]) {
    sector(radius,outer,0,2*Math.PI,level,level,tint);
    radius=outer;
  }
  for(const [start,end] of [[-1.95,-1.33],[-1.22,.57],[.69,1.46]]) {
    for(let tier=0;tier<9;tier++) {
      const inner=22+tier*2.9,outer=inner+2.9,y=level+.27*(tier+1);
      sector(inner,inner+.06,start,end,y-.27,y,'#b49680');
      sector(inner+.06,outer,start,end,y,y,'#d5c1a7');
    }
  }
  for(const [a,b] of [[-1.33,-1.22],[.57,.69]]) sector(22,48.1,a,b,level,level+2.45,'#bcaa97');
  // A light segmented canopy covers only the east outer seating, as seen in the orthophoto.
  for(let i=0;i<8;i++) {
    const a=-.94+i*.19,b=a+.18,mid=(a+b)/2;
    const rim=[arc(42,a,level+4.9),arc(48,a,level+5.1),arc(48,b,level+5.1),arc(42,b,level+4.9)];
    const peak=arc(45,mid,level+7.1);
    for(let k=0;k<4;k++) batch.top([rim[k],rim[(k+1)%4],peak],'#eee8d8');
    for(const r of [42,48]) {
      const [x,,z]=arc(r,mid,0);
      cylinder(batch,x,z,level+1.8,level+5.1,.11,.11,'#c3bdad',5);
    }
    obstacles.add(rim.map(([x,,z])=>[x,z]),peak[1]);
  }
}

function academy(batch,geo,obstacles) {
  const xy=localFrame(academyCentre,academyAngle), plot=rect(xy,0,0,44.7,37);
  const base=Math.max(...plot.map(p=>terrain(geo,...p)))+.21;
  foundation(batch,geo,plot,base,'#afa892','#d5c5ac');
  // Long western lecture hall, opposite gate range and two side galleries around open sky.
  for(const [u,v,w,d,h,rise] of [[-15.5,0,12.2,35.6,4.7,2.65],[16.8,0,8,26,3.9,1.65],
    [2,-13.7,22.7,8.6,3.95,1.9],[2,13.5,22.7,9.1,4.0,1.9]]) {
    const walls=rect(xy,u,v,w,d), eaves=rect(xy,u,v,w+1.65,d+1.65);
    prism(batch,walls,base,base+h,'#ede9dc',null);
    prism(batch,eaves,base+h,base+h+.23,'#635e59','#777c79',0,0,rise,litSurface.pantile);
    obstacles.add(eaves,base+h+.23+rise);
  }
  // Columns and openings face the courtyard. All parts share the bank mesh and material.
  for(const u of [-9.3,12.7]) {
    for (const v of [-8,-4,0,4,8]) {
      const [x,z]=xy(u,v);
      cylinder(batch,x,z,base,base+3.82,.19,.19,'#825540',7);
      prism(batch,rect(xy,u+(u<0?-.21:.21),v, .18,2.5),base+.47,base+3.54,'#67584e','#67584e');
    }
  }
  const [x,z]=xy(4,1);
  cylinder(batch,x,z,base,base+.22,3.25,3.25,'#aa8b73',18,0,'#94775e');
}

function civicGarden(batch,geo) {
  // Stone terrace on the axis between the hall and Hubin North Road, within the public lawns.
  const xy=localFrame([-4058,-110],-.35);
  for(let i=0;i<8;i++) {
    const v=-20.6+i*5.15;
    groundPaving(batch,geo,xy,[-24.3,24.3,v,v+5.15],i%2 ? '#c5bfad' : '#aead9e');
  }
  const ring=rect(xy,0,-7.2,11.2,7.1);
  const base=Math.max(...ring.map(p=>terrain(geo,...p)))+.31;
  prism(batch,ring,base-.75,base+.43,'#b1ada2','#d2cabc');
  prism(batch,rect(xy,0,-7.2,6.8,3.9),base+.43,base+1.17,'#aaa59a','#c2beb1');
}

export function buildYundangCorridor(batch,geo,obstacles) {
  for(const walk of waterfrontWalks) paving(batch,geo,walk);
  civicGarden(batch,geo);
  theatre(batch,geo,obstacles);
  academy(batch,geo,obstacles);
  // East park's semicircular lookout projects beyond the straight tangent of the bank.
  const x=-3211,z=-171.2,y=terrain(geo,x,z)+.29,r=9.2;
  const xy=localFrame([x,z],-.16);
  const rim=Array.from({length:17},(_,i)=>xy(r*Math.cos(-Math.PI/2+i*Math.PI/16),r*Math.sin(-Math.PI/2+i*Math.PI/16)));
  prism(batch,rim,-.75,y,'#aba18f','#c79f87',0,0,0,17);
  pathTube(batch,rim.map(p=>up(p,y+.96)),.074,'#aaa693',6);
  for(const [px,pz] of rim.filter((_,i)=>i%2===0)) cylinder(batch,px,pz,y,y+.96,.07,.07,'#a5a393',5);
}
