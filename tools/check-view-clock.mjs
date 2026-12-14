import assert from 'node:assert/strict';
import {setViewTime,clockMinute,readViewTime} from '../src/view-clock.js';
import {cameraLink,decodeCamera} from '../src/camera-link.js';
const url=new URL('http://127.0.0.1/?tour=panorama&time=sunset&view=east&traffic=peak&sky=rise&streamStats');
const pose={position:{x:-2079,y:102,z:292},angle:{x:-.42453,z:0},heading:-.56357,fov:55};
const shared=cameraLink(url,pose,'sili-court');
for(let minute=0;minute<1440;minute++){
  setViewTime(shared,{minute:minute+.99});
  assert.equal(clockMinute(readViewTime(shared.searchParams)),minute);
}
for(const bad of ['2360','2400','-100','012','12:00','NaN','6080','0000&time=0100','9999999']){
  assert.equal(readViewTime(new URLSearchParams('time='+bad)),undefined);
}
for(const mode of ['afternoon','morning','night','blue','sunset']){
  assert.equal(readViewTime(setViewTime(shared,{minute:360},mode).searchParams),mode);
}
setViewTime(shared,{minute:884,day:{localDate:'2026-11-27'}});
assert.equal(shared.searchParams.get('demoDay'),'2026-11-27');
const saved=shared.href;
setViewTime(shared,{minute:884});
assert(!shared.searchParams.has('demoDay'));
assert.equal(shared.searchParams.get('time'),'1444');
assert(decodeCamera(shared.searchParams.get('cam')));
assert(!shared.searchParams.has('sky') && !shared.searchParams.has('traffic') && shared.searchParams.has('streamStats'));
console.log(JSON.stringify({minutes:1440,named:5,invalid:9,saved,today:shared.href},null,2));
