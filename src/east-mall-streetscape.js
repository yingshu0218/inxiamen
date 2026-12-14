import { ellipse, localFrame, paveFootprint } from './landmark-forms.js';
import { measuredPath, ribbon } from './old-town-layout.js';
import { litSurface, mix } from './scenery-mesh.js';

export const eastMallViews = [
  { id:'huli-wanda', name:'湖里万达广场', kind:'金山路与仙岳路东南角 · 从西北看商场入口和双采光罩',
    x:4800,z:-3057,focusHeight:35,fov:55,chartName:'湖里万达广场',chartOffset:[9,9],
    view:{x:4490,y:225,z:-3287},portraitView:{x:4380,y:312,z:-3369},portraitFovBoost:21 },
  { id:'wuyuan-wanyue', name:'厦门建发湾悦城', kind:'五缘湾 · 从东侧看流线屋面、开敞入口与商业步行街',
    x:3215,z:-4247,focusHeight:23,fov:53,chartName:'建发湾悦城',chartOffset:[8,-8],
    view:{x:3488,y:220,z:-4384},portraitView:{x:3600,y:297,z:-4440},portraitFovBoost:25 },
];

// Only the frontage anchors belong in the live landmarks module. The ordinary
// roofs, collision rings and retirement records live in the baked city blocks.
export const eastMallFrontageAnchors = {
  wanda:{datum:24.5,wall:[[4729,-3136],[4818.5,-3176.5]]},
  wanyue:{datum:6.7,roofHeight:17.8,wall:[
    [3276.6,-4379],[3295.4,-4339.1],[3295,-4294.9],[3273.8,-4254.2],
    [3258.1,-4189.7],[3256.5,-4133.3],[3205.4,-4135.5],
  ]},
};
const {wanda:mall,wanyue:retail} = eastMallFrontageAnchors;
const bayEast = retail.wall;
const bayStreet = [[3190,-4283],[3193,-4258],[3189,-4228],[3186,-4195],[3190,-4165],[3198,-4139],[3214,-4119]];
const bayTerracePath = [[3148,-4337],[3174,-4334],[3199,-4331],[3216,-4322],[3227,-4301]];

function frontage(batch,a,b,floor) {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  function point(t,y,out) {
    return [mix(a[0],b[0],t)+dz*out/length,floor+y,mix(a[1],b[1],t)-dx*out/length];
  }
  return {
    point,
    band(from,to,bottom,top,color,style,out=.17) {
      batch.face([point(from,bottom,out),point(from,top,out),point(to,top,out),point(to,bottom,out)],
        color,style,.4,[[0,0],[0,top-bottom],[length*(to-from),top-bottom],[length*(to-from),0]]);
    },
  };
}

// The material and paving overlays leave the surveyed building bodies and
// their collision surfaces owned by the normal city-volume provider.
export function buildWandaFrontage(batch,geo,lamps,index,signs) {
  const ground=(x,z)=>geo.heightAt(x,z)+.20;
  const plaza=[[4685,-3134],[4707,-3155],[4721,-3137],[4762,-3155],[4798,-3171],
    [4791,-3183],[4742,-3166],[4709,-3163],[4690,-3154]];
  paveFootprint(batch,plaza,ground,'#b9b4ac',2);

  const [a,b]=mall.wall;
  const {point,band}=frontage(batch,a,b,mall.datum);
  band(.04,.96,.0,6.6,'#858f92',litSurface.shopfront);
  band(.20,.88,6.6,18.9,'#cdc9c4',litSurface.mediaStone);
  band(.28,.68,6.7,13.0,'#52707d',litSurface.mediaGlass,.24);
  band(.25,.89,18.1,18.65,'#e4e0d5',22,.26);
  // The two light diagonals frame the glass entrance and media panel.
  for (const start of [.12,.69]) {
    batch.face([point(start,7.4,.25),point(start+.16,16.2,.25),point(start+.174,16.2,.25),
      point(start+.014,7.4,.25)],'#dfdcd1',litSurface.lianqianLED);
  }
  const signEnds=[point(.67,16.5,.29),point(.90,16.5,.29)];
  signs.push({label:'万达广场',a:[signEnds[0][0],signEnds[0][2]],b:[signEnds[1][0],signEnds[1][2]],
    y:signEnds[0][1],height:3.15,ink:'#dc4d48'});
}

export function buildWanyueFrontage(batch,geo,lamps,index,signs) {
  const ground=(x,z)=>geo.heightAt(x,z)+.19;
  const openPlaza=[[3284,-4356],[3309,-4355],[3331,-4340],[3339,-4321],[3325,-4301],
    [3300,-4295],[3297,-4339]];
  paveFootprint(batch,openPlaza,ground,'#c2b9a8',3);
  paveFootprint(batch,[[3311,-4346],[3331,-4337],[3335,-4323],[3323,-4308],[3306,-4308],[3307,-4328]],
    (x,z)=>ground(x,z)+.04,'#869b71',2);
  paveFootprint(batch,[[3181,-4139],[3203,-4145],[3203,-4132],[3254,-4130],
    [3271,-4122],[3257,-4110],[3201,-4111]],ground,'#b9b1a2',2);
  ribbon(batch,measuredPath(bayStreet).sections(3),-3.3,3.3,ground,'#bcad9b',22);
  ribbon(batch,measuredPath(bayStreet).sections(3),-3.3,-2.8,(x,z)=>ground(x,z)+.025,'#d1c5af',22);

  for (let i=0;i<bayEast.length-1;i++) {
    const {band}=frontage(batch,bayEast[i],bayEast[i+1],retail.datum);
    band(.0,1,3.3,13,'#8c9e9f',litSurface.railGlass,.14);
    band(.0,1,13,14.3,'#e2ded2',litSurface.railEave,.19);
    band(.0,1,16.5,17.4,'#e6e0d4',litSurface.railEave,.22);
  }
  const entrance=frontage(batch,bayEast[1],bayEast[2],retail.datum);
  entrance.band(.17,.82,2.3,9.0,'#627a80',litSurface.shopfront,.23);
  entrance.band(.11,.87,10.2,11.2,'#d8d2c7',litSurface.railEave,.27);
  const a=entrance.point(.27,11.7,.32),b=entrance.point(.72,11.7,.32);
  signs.push({label:'湾悦城',a:[a[0],a[2]],b:[b[0],b[2]],y:a[1],height:2.7,ink:'#eadecd'});

  const roof=retail.datum+retail.roofHeight;
  ribbon(batch,measuredPath(bayTerracePath).sections(2),-1.5,1.5,()=>roof+.05,'#cfc7b7',22);
  for (const [x,z,w,d] of [[3164,-4327,12,5.0],[3184,-4324,12,5.2],[3214,-4308,8,4.5]]) {
    paveFootprint(batch,ellipse(localFrame([x,z],.21),0,0,w*.5,d*.5,12),()=>roof+.06,'#879673',1);
  }
}
