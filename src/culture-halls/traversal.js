import { culturePoint } from '../venue-layout.js';
import { measuredPath } from '../measured-path.js';
import { publicWalks } from './layout.js';

const paths=publicWalks.map(({points,width})=>({
  line:measuredPath(points.map(p=>culturePoint(...p))),
  width:width/2,
}));

const registered=new WeakSet();

export function registerCultureWalks(geo) {
  if(registered.has(geo))return;
  registered.add(geo);
  const prior=geo.resolveFreeCameraStep;
  const onWalk=(x,z)=>paths.some(({line,width})=>line.nearest(x,z).distance<=width);
  geo.resolveFreeCameraStep=(from,to)=>{
    const original=prior?.(from,to);
    if(original)return original;
    if(to.y!==from.y || to.x < -2360 || to.x > -1890 || to.z < -1640 || to.z > -1170) return;
    if(!onWalk(from.x,from.z) || !onWalk(to.x,to.z))return;
    const ground=geo.heightAt(from.x,from.z);
    const clearance=from.y-ground;
    if(clearance<1.3 || clearance>2.65)return;
    const change=geo.heightAt(to.x,to.z)-ground;
    // Keep an eye-level visit continuous on the downhill forecourt. The usual
    // free-flight rule stays in charge of large steps and manual altitude.
    if(change<0 && change>-.22)return {...to,y:to.y+change};
  };
}
