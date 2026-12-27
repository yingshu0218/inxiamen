// The 787 and free camera share one resource. Keep it across brief descents
// and camera cuts, then release the regional material map, mesh and GPU bindings.
export function regionalTerrain(geo,scene,shade,load=async()=>{
  const {loadArrivalTerrain}=await import('./arrival-terrain.js');
  return loadArrivalTerrain(geo);
}){
  let terrain,request,wanted=false,dead=false,releaseAt=0,retryAt=0;
  let loads=0,unloads=0,errors=0;
  function free(mesh){
    mesh.removeFromParent();
    mesh.material.map.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
    unloads++;
  }
  function ensure(){
    wanted=true;releaseAt=0;
    if(terrain){terrain.visible=true;return Promise.resolve(terrain);}
    if(request)return request;
    request=load().then(mesh=>{
      loads++;
      if(dead || !wanted){free(mesh);return;}
      shade(mesh);
      scene.add(mesh);
      terrain=mesh;
      return mesh;
    }).catch(error=>{
      errors++;
      retryAt=performance.now()+15000;
      throw error;
    }).finally(()=>{request=null;});
    return request;
  }
  function update(position,freeCamera,required,enabled=true,now=performance.now()){
    if(dead)return geo;
    const {x,y,z}=position,b=geo.bounds;
    const gap=Math.min(x-b.xmin,b.xmax-x,z-b.zmin,b.zmax-z);
    const need=required || freeCamera && (gap<=0 || enabled && (y>=(wanted?1050:1550) || gap<(wanted?3800:2750)));
    if(need){
      wanted=true; releaseAt=0;
      if(terrain)terrain.visible=true;
      else if(!request && now>=retryAt)ensure().catch(error=>console.warn('外围地形暂未加载',error));
    }else{
      wanted=false;
      if(terrain){
        terrain.visible=false;
        if(!releaseAt)releaseAt=now+8000;
        if(now>=releaseAt){free(terrain);terrain=null;releaseAt=0;}
      }
    }
    return terrain?.visible?terrain.userData.geography:geo;
  }
  return {
    ensure,update,
    get region(){return terrain?.visible?terrain.userData.geography:geo;},
    stats(){
      const g=terrain?.geometry;
      return {wanted,loading:!!request,visible:!!terrain?.visible,loads,unloads,errors,
        triangles:g?g.index.count/3:0,geometryBytes:g?g.index.array.byteLength+
          Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0):0};
    },
    clear(){
      wanted=false;
      if(terrain){free(terrain);terrain=null;}
    },
    dispose(){dead=true;this.clear();},
  };
}
