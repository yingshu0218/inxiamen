import {commuteDemoDate} from './commute-views.js';

export function clockMinute(text){
  if(typeof text!=='string'|| !/^(?:[01]\d|2[0-3])[0-5]\d$/.test(text))return;
  return Number(text.slice(0,2))*60 + Number(text.slice(2));
}
export function readViewTime(params){
  if(params.getAll('time').length!==1)return;
  const text=params.get('time');
  if(['sunset','night','blue','afternoon','morning'].includes(text)||clockMinute(text)!==undefined)return text;
}

// Store one initial minute. Playback continues normally and never rewrites
// browser history simply because another simulation minute has elapsed.
export function setViewTime(url,{minute,day},preset){
  if(!Number.isFinite(minute))return url;
  const m=(Math.floor(minute)%1440+1440)%1440;
  const pad=v=>String(v).padStart(2,'0');
  url.searchParams.set('time',preset??pad(Math.floor(m/60))+pad(m%60));
  for(const key of ['sky','traffic','demoDay'])url.searchParams.delete(key);
  if(day?.localDate===commuteDemoDate)url.searchParams.set('demoDay',commuteDemoDate);
  return url;
}
