import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
const world=await openWorld(process.cwd(),false,{packed:true});
const {load,geo,three:T}=world;
try{
  const {largeVesselView}=await load('src/transport-menu.js');
  const {buildDongduPort}=await load('src/landmark-dongdu-port.js');
  const {maritimeRoutes,sampleMaritimeVessel}=await load('src/maritime-routes.js');
  const {vesselProfiles}=await load('src/maritime-vessels.js');
  const port=new T.Group();
  buildDongduPort(port,geo,new T.MeshBasicMaterial({side:T.DoubleSide}),{add(){}},{add(){}});
  port.updateMatrixWorld(true);
  const quay=port.getObjectByName('海天与象屿');
  assert(quay);
  const route=maritimeRoutes.find(r=>r.berth);
  const {length:L,beam:B,deck}=vesselProfiles.cargo[route.variant];
  const report={};
  for(const [w,h] of [[390,844],[960,540],[768,1024],[1920,974]]){
    const t=T.MathUtils.clamp((.98-w/h)/.5,0,1);
    const row={blocked:0,originalBlocked:0,rays:0,frames:0,left:1,right:0,top:1,bottom:0,bridgeHits:0};
    report[w]=row;
    const at=v=>new T.Vector3(v.x,v.y,v.z);
    const start=14*3600+44*60;
    for(let second=start-45;second<=start+190;second+=5){
      const {position:p,heading}=sampleMaritimeVessel(route,second);
      const target={...p,id:route.id,length:L,heading};
      const next=largeVesselView(target,6), prior=largeVesselView({...target,id:'maritime-east-harbour-cargo'},6);
      const prev=new T.Vector3(p.x-L*Math.sin(heading),6+.67*L,p.z+L*Math.cos(heading));
      assert(at(prior.view).distanceTo(prev)<1e-8 && !prior.portraitView && prior.portraitFovBoost===23);
      const camera=new T.PerspectiveCamera(55+t*next.portraitFovBoost,w/h,.3,80000);
      camera.position.copy(at(next.view)).lerp(at(next.portraitView),t);
      camera.lookAt(p.x,next.focusHeight,p.z);
      camera.updateMatrixWorld();
      row.frames++;
      const points=[[0,deck,-L*.5],[0,2,L*.5],[0,23,L*.343],[-B*.465,20.5,L*.343],[-B*.46,9,L*.34]];
      for(let j=0;j<=8;j++)points.push([-B*.45,deck,L*(j-4)*.1]);
      for(const [x,y,z] of points){
        const worldPoint=new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),-heading).add(p);
        const ndc=worldPoint.clone().project(camera);
        const u=(ndc.x+1)*.5,v=(1-ndc.y)*.5;
        row.left=Math.min(row.left,u);row.right=Math.max(row.right,u);
        row.top=Math.min(row.top,v);row.bottom=Math.max(row.bottom,v);
        const blocked=eye=>{
          const dir=worldPoint.clone().sub(eye),dist=dir.length();
          return new T.Raycaster(eye,dir.normalize(),.01,dist-.01).intersectObject(quay,false).length>0;
        };
        row.rays++;
        if(blocked(prev))row.originalBlocked++;
        if(blocked(camera.position)){
          row.blocked++;
          if(z>L*.32)row.bridgeHits++;
        }
      }
    }
  }
  console.log(JSON.stringify(report,null,2));
  for(const r of Object.values(report))assert(r.originalBlocked && !r.blocked && r.top>.22 && r.bottom<.74 && r.left>.045 && r.right<.955);
}finally{await world.close();}
