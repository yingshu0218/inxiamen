import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {writeFileSync as write} from 'node:fs';
const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null,ws:false},optimizeDeps:{noDiscovery:true}});
try{
  const {sportsSites}=await vite.ssrLoadModule('/src/sports/index.js');
  const {parkViews}=await vite.ssrLoadModule('/src/parks/views.js');
  const {venueViews}=await vite.ssrLoadModule('/src/route.js');
  const summarize=rows=>rows.map(({id,name,kind,x,z})=>({id,name,kind,x,z}));
  const parks=summarize(parkViews.filter(s=>/周边定位|项目范围参考|邻近位置参考|门牌定位/.test(s.kind)));
  const schools=sportsSites.filter(s=>s.id.startsWith('sport-campus-') && s.status==='built' && s.parts?.length && !s.parts.some(p=>p.kind==='hall'))
    .map(({id,name,parts})=>({id,name,parts:[...new Set(parts.map(p=>p.kind))]}));
  const pending=sportsSites.filter(s=>s.status==='pending').map(({id,name,status,evidence})=>({id,name,status,evidence}));
  const annotated = new Set(venueViews.filter(v=>v.locationNote).map(v=>v.id));
  for(const s of [...parks,...schools])assert(annotated.has(s.id),s.id);
  for(const s of pending)assert(!venueViews.some(v=>v.id===s.id),s.id);
  const result={parks,schools,pending};
  console.log(Object.entries(result).map(([k,a])=>[k,a.length]),annotated.size);
  write(process.argv[2],JSON.stringify(result,null,2));
}finally{await vite.close();}
