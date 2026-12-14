// Load the same Vite JSON/terrain dependencies as the production game.
import {createServer} from 'vite';

export async function loadHuandaoGeography(){
  const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
    server:{ws:false,middlewareMode:true,hmr:false,watch:null}});
  try{
    const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
    return loadMainlandRoadGeography();
  }finally{await vite.close();}
}
