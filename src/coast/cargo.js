import {up} from '../landmark-forms.js';
import {cargoDoor,cargoSide,cargoTop} from './terminal-surfaces.js';

// Ring starts with a long side, positive winding in x/z. Extend the wall
// into the ground on a slope without changing the visible 2.59 m tier pitch.
export function freight(batch,ring,y,rows,levels,tint,skirt=0) {
  const top=y+2.59*levels;
  const seed=Math.abs(Math.round(ring[0][0]*17+ring[0][1]*13))%241;
  for (let i=0;i<4;i++) {
    const a=ring[i],b=ring[(i+1)%4],n=i%2?rows:1;
    batch.face([up(a,y-skirt),up(a,top),up(b,top),up(b,y-skirt)],tint,
      i%2?cargoDoor:cargoSide,seed,[[0,-skirt/2.59],[0,levels],[n,levels],[n,-skirt/2.59]]);
  }
  batch.top(ring.map(p=>up(p,top)),tint,cargoTop,seed,[[0,0],[1,0],[1,rows],[0,rows]]);
  return top;
}
