// Surface flight wind is bounded for the light aircraft. Wave advection
// integrates from the last position, so a forecast update cannot jump the sea.
export function updateSeaWeather(state,drift,dt){
  const {time:t,cloudWindX,cloudWindZ,rain}=state;
  const observed=Number.isFinite(cloudWindX)&&Number.isFinite(cloudWindZ);
  const x=observed?cloudWindX:(.65+.48*Math.sin(t/76))*(1+rain*1.8);
  const z=observed?cloudWindZ:(-.46+.36*Math.sin(t/92))*(1+rain*1.4);
  const speed=Math.hypot(x,z);
  const factor=6/Math.max(6,speed);
  state.wind.x=x*factor;
  state.wind.z=z*factor;
  state.seaState=Math.min(1.65,.80+.32*state.cloud+.43*rain+.025*Math.min(15,speed));
  if(t===0){drift.x=0;drift.y=0;}
  drift.x-=state.wind.x*dt*.36;
  drift.y-=state.wind.z*dt*.36;
}
