import { litSurface, prism, signedArea } from './scenery-mesh.js';
import { residentialFacades, residentialFloorPitch } from './residential-facades.js';

// Material families follow rows of buildings. No random offset to a wall,
// opening or roof: the same elevations and bays survive a tile handoff.
const finishes = {
  sand: {pier:'#d5c6ad', wall:'#c0b099', recess:'#977e69', shade:'#806957', glass:'#698187', coping:'#ece2d0'},
  pearl:{pier:'#dddcd1', wall:'#c3c3bb', recess:'#899a9a', shade:'#68787d', glass:'#65838b', coping:'#eeeade'},
  clay: {pier:'#d9cbb9', wall:'#beaa93', recess:'#a2705c', shade:'#845949', glass:'#6c8185', coping:'#e7dfce'},
  grey: {pier:'#ced2cf', wall:'#a9b5b4', recess:'#758895', shade:'#53636e', glass:'#577481', coping:'#e2e4dd'},
};

function finish({x,z}, seed) {
  if (z < -6500) return finishes.sand;
  if (x < -2700) return finishes.pearl;
  if (x > 4300) return z < -4100 ? finishes.clay : finishes.pearl;
  if (x > 2000) return z < -755 ? finishes.grey : finishes.sand;
  return [finishes.pearl, finishes.sand, finishes.clay, finishes.grey][Math.floor(4*seed)];
}

// Reject a reveal if a return on an irregular plan cuts through it. Transform
// the other wall segments into the local bay frame and clip to its rectangle.
function clearsWall(ring, edge, ux, uz, left, right, depth) {
  const [x,z] = ring[edge];
  for (let i=0; i<ring.length; i++) {
    if (i===edge) continue;
    const a=ring[i], b=ring[(i+1)%ring.length];
    const dx=a[0]-x, dz=a[1]-z, sx=b[0]-a[0], sz=b[1]-a[1];
    let lo=0, hi=1;
    function intersects(p, step, min, max) {
      if (Math.abs(step)<1e-8) return min<=p && p<=max;
      const start=(min-p)/step, end=(max-p)/step;
      lo=Math.max(lo,Math.min(start,end));
      hi=Math.min(hi,Math.max(start,end));
      return lo<=hi;
    }
    if (intersects(dx*ux+dz*uz,sx*ux+sz*uz,left-.08,right+.08) &&
        intersects(dz*ux-dx*uz,sz*ux-sx*uz,-.08,depth+.08)) return false;
  }
  return true;
}

function walls(batch, b, bottom, top, near, paint, seed) {
  const outline=b.rings[0];
  const ring=signedArea(outline)>0 ? outline : outline.toReversed();
  const profile=b.facade?.profile;
  const slab=profile?.type==='slab', type=slab?'slab':'tower';
  const pitch=residentialFloorPitch[type];
  const floors=profile?.floorCount ?? Math.max(1,Math.round((top-bottom)/pitch));
  const storey=(top-bottom)/floors;
  for(let i=0; i<ring.length; i++) {
    const a=ring[i], b1=ring[(i+1)%ring.length];
    const length=Math.hypot(b1[0]-a[0],b1[1]-a[1]);
    if (length<.001) continue;
    const ux=(b1[0]-a[0])/length, uz=(b1[1]-a[1])/length;
    const at=(s,d,y)=>[a[0]+s*ux-d*uz,y,a[1]+s*uz+d*ux];
    function face(l,r,d,e,y,h,color,windowSeed) {
      const corners=[at(l,d,y),at(l,d,h),at(r,e,h),at(r,e,y)];
      if (windowSeed===undefined) return batch.face(corners,color);
      // End on complete shader bays. Integer rows keep the concrete slabs
      // below the panes, including when real height / floor count is fractional.
      const cell=(slab?4.3:3.35)*(.84+.38*((windowSeed*53.7)%1));
      const width=cell*Math.max(1,Math.round((r-l)/cell));
      const v=floors*pitch;
      batch.face(corners,color,residentialFacades[type],windowSeed,[[0,0],[0,v],[width,v],[width,0]]);
    }
    const panel=(l,r,d,color,glazing)=>face(l,r,d,d,bottom,top,color,glazing);
    const flank=Math.abs(uz)>.84 && length<14;
    if (length<6.4 || flank) {
      panel(0,length,0,length<3.2 ? paint.pier : paint.wall,length<3.2 ? undefined : seed);
      continue;
    }
    const spans=Math.max(1,Math.round(length/(slab ? 8.6 : 6.9)));
    const span=length/spans;
    for(let j=0;j<spans;j++){
      // Paired balcony stacks frame a narrower plane of ordinary windows.
      const stack=Math.min(j,spans-j-1);
      const recessed=stack%3===0 || (slab && spans>3 && stack%3===1);
      const l=span*j, r=span*(j+1), margin=Math.min(.82,.09*span);
      const start=l+margin, end=r-margin;
      const key=(seed+i*.167+j*.313)%1;
      if (!recessed) {
        panel(l,r,0,paint.wall,key);
        continue;
      }
      const depth=slab ? .94 : .76;
      const inset=near && clearsWall(ring,i,ux,uz,start,end,depth) ? depth : 0;
      panel(l,start,0,paint.pier);
      panel(end,r,0,paint.pier);
      panel(start,end,inset,paint.recess,key);
      if (!inset) continue;
      face(start,start,0,inset,bottom,top,paint.shade);
      face(end,end,inset,0,bottom,top,paint.shade);
      batch.top([at(start,0,bottom),at(start,inset,bottom),at(end,inset,bottom),at(end,0,bottom)],paint.wall);
      batch.face([at(start,0,top),at(end,0,top),at(end,inset,top),at(start,inset,top)],paint.shade);
      // Horizontal slab edges, glass balustrades and their inset top faces.
      for (let k=0;k<floors;k++) {
        const y=bottom+k*storey;
        const band=k===0 || (k+1)%9===0;
        const sill=y+(band?.44:.23);
        face(start,end,.05,.05,y,sill,band ? paint.coping : paint.pier);
        face(start,end,.13,.13,sill,y+.92,paint.glass);
        batch.top([at(start,.05,sill),at(start,inset,sill),at(end,inset,sill),at(end,.05,sill)],paint.wall);
      }
    }
  }
}

// All roof levels are real collision surfaces, from the walkable deck through
// the annular parapet to the lift overrun. The top is the source height.
export function drawIslandHighrise(batch,b,bottom,base,top,level,seed) {
  const [ring]=b.rings, near=level==='near';
  const paint=finish(b,seed);
  const deck=top-2.85, sill=base+3.85, cornice=deck-.64;
  prism(batch,ring,bottom,sill-.42,paint.shade,null,litSurface.graniteFacing,seed);
  prism(batch,ring,sill-.42,sill,paint.pier,null);
  if (b.use===1) walls(batch,b,sill,cornice,near,paint,seed);
  else prism(batch,ring,sill,cornice,'#95abb0',null,litSurface.office,seed);
  prism(batch,ring,cornice,deck,paint.coping,'#919794',0,seed,0,22);
  prism(batch,ring,deck,deck+.48,paint.pier,paint.coping,0,seed,0,22,[b.terrace]);
  prism(batch,b.roofCore,deck,top-.83,paint.wall,null);
  prism(batch,b.roofCore,top-.83,top-.28,paint.shade,null);
  prism(batch,b.roofCore,top-.28,top,paint.coping,'#cac9bb',0,seed,0,22);
}
