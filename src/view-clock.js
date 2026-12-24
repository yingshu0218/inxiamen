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

export function clockText(minute) {
  const v = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
}
export function lightPresetMinute(day, preset) {
  const minute=clockMinute(preset);
  if(minute!==undefined)return minute;
  if (preset === 'morning') return Math.round(day.sunrise + 165);
  if (preset === 'night') return 20 * 60 + 30;
  if (preset === 'afternoon') return Math.round(day.sunset - 155);
  return Math.round(day.sunset + (preset === 'blue' ? 20 : -45));
}
