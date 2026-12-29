import * as THREE from 'three';
import {batch,canvasOf,canvasMap,ellipsoid,mesh,rod,sectionAt,standard,surface} from './aircraft.js';
import {clearAirGLSL} from './sky-radiance.js';
import {cloudViewGLSL} from './cloud-view.js';

// A fictional light sightseeing twin. Local +X is starboard, the nose faces -Z.
// Each former is [station, half beam, belt line, crown, keel], in metres.
const stations = [
  [-3.22,.018,-.26,-.24,-.28],[-3.17,.252,-.24,-.09,-.42],
  [-2.99,.52,-.17,.18,-.57],[-2.66,.73,-.09,.47,-.69],
  [-2.15,.905,.02,.82,-.78],[-1.64,.98,.05,1.01,-.82],
  [-1.08,1.02,.06,1.085,-.83],[.44,1.03,.06,1.09,-.82],
  [1.15,.975,.075,1.045,-.765],[1.85,.798,.18,.96,-.567],
  [2.58,.516,.35,.84,-.062],[3.24,.314,.495,.79,.19],
  [4.1,.24,.551,.774,.328],[6.1,.16,.682,.844,.524],
  [7.07,.133,.762,.9,.624],[7.35,.05,.78,.84,.72],
];
const {PI,sin,cos}=Math, tau=2*PI;
const {lerp, smoothstep}=THREE.MathUtils;
const orange='#ec5624', ink='#082b3f', white='#fcf6e3', gold='#ffc04e';
const mainRadius=5.46, tailRadius=.927;
const beamPower=.76;

// Paint follows the full wrap of each half shell. The stripe climbs the
// boom, but the lettering has the same reading direction on either side.
function livery() {
  const [canvas,c]=canvasOf(2048,1024);
  for(const side of [1,-1]){
    c.save();
    c.translate(side>0?2048:0,side>0?0:512);
    c.scale(-side,1);
    c.fillStyle=white;c.fillRect(0,0,2048,512);
    function band(paint,start,...rows){
      c.beginPath();c.moveTo(0,start);
      for(const curve of rows)c.bezierCurveTo(...curve);
      c.lineTo(2048,512);c.lineTo(0,512);c.closePath();
      c.fillStyle=paint;c.fill();
    }
    band(orange,308,[425,327,754,344,962,244],[1170,140,1475,204,2048,176]);
    band(gold,326,[485,343,690,360,973,270],[1198,199,1480,281,2048,223]);
    band(white,332,[479,350,712,364,980,279],[1192,218,1479,299,2048,242]);
    band('#148698',351,[407,369,752,380,990,302],[1200,234,1460,329,2048,294]);
    band(ink,364,[506,392,764,387,982,317],[1270,253,1576,364,2048,319]);
    c.fillStyle=orange;c.fillRect(0,0,2048,66);
    c.fillRect(1772,0,276,154);
    c.fillStyle=ink;
    for(const x of [1775,1818,1861])c.fillRect(x,37,18,430);
    c.save();
    c.translate(1440,175);c.scale(-side,2.72);
    c.font='bold 42px sans-serif';c.textAlign='center';c.fillText('LU–01',0,0);
    c.restore();
    c.save();
    c.translate(974,205);c.scale(-side,.84);
    c.font='bold 30px sans-serif';c.textAlign='center';c.fillText('鹭岛',0,0);
    c.font='bold 13px sans-serif';c.fillText('X I A M E N',0,18);
    c.restore();
    c.restore();
  }
  return canvasMap(canvas);
}

function glassFinish(sky) {
  const mat=standard('#102f43',.145,.45,{emissive:0x010305});
  if(!sky)return mat;
  mat.customProgramCacheKey=()=> 'helicopter-canopy';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,sky);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      ${cloudViewGLSL}
      ${clearAirGLSL}
      uniform vec3 facadeSun, facadeHaze;
      uniform float facadeCover,facadeMist,facadeDusk,facadeNight;`)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 air=clearAir(ray,facadeSun,facadeCover,facadeMist,facadeDusk,facadeNight,facadeHaze);
      vec4 vapor=textureLod(cloudLight,airUV(ray),1.);
      vec3 light=air*(1.-vapor.a)+3.*vapor.rgb;
      float rim=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
      totalEmissiveRadiance+=mix(vec3(.018,.035,.047)*(1.-facadeNight),light,smoothstep(-.22,.15,ray.y))
                           *vec3(.36,.76,1.)*(.19+.44*rim);`);
  };
  return mat;
}

function shell(side,z,a,pad=0) {
  const [w,y,top,bottom]=sectionAt(stations,z);
  const x=side*(w+pad)*Math.pow(Math.max(0,cos(a)),beamPower);
  const r=(a>=0 ? top-y : y-bottom)+pad;
  return [x,y+r*Math.sign(a)*Math.pow(Math.abs(sin(a)),.88),z];
}

function trim(group,paint,pts,r){
  const path=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
  mesh(group,new THREE.TubeGeometry(path,Math.max(8,pts.length*2),r,6),paint);
}

function cabin(body,materials,coarse=false) {
  const {paint,glass,seal,trimMetal,navy}=materials;
  for(const side of [-1,1]){
    mesh(body,surface(coarse?22:106,coarse?9:32,(u,v)=>{
      const p=shell(side,lerp(-3.22,7.35,u),PI*(v-.5));
      return [...p,side===1?1-u:u,(side===1?.5:0)+v*.5];
    },side>0),paint);
    // Conform each pane and its rubber seal to the same curved formers.
    const window=(at,nu,nv)=>{
      mesh(body,surface(coarse?4:nu,coarse?3:nv,(u,v)=>at(u,v,.014),side>0),glass);
      if(coarse)return;
      const pts=[];
      for(let i=0;i<nu;i++)pts.push(at(i/nu,0,.014));
      for(let i=0;i<nv;i++)pts.push(at(1,i/nv,.014));
      for(let i=0;i<nu;i++)pts.push(at(1-i/nu,1,.014));
      for(let i=0;i<nv;i++)pts.push(at(0,1-i/nv,.014));
      pts.push(pts[0]);
      trim(body,seal,pts,.021);
    };
    // Split wraparound windshield. The strip at the crown is the centre post.
    window((u,v,pad)=>{
      const a=lerp(-.17+.065*u,1.536,v);
      const z=lerp(-3.047-.126*v,-2.13+.55*v,u);
      return shell(side,z,a,pad);
    },12,14);
    for(const [front,aft,sweep] of [[-2.06,-.99,.42],[-.92,.112,.015],[.188,1.33,-.006]]){
      window((u,v,pad)=>{
        const edge=Math.max(0,Math.abs(2*v-1)-.785)/.215;
        const round=.119*(1-Math.sqrt(Math.max(0,1-edge*edge)));
        return shell(side,lerp(front+sweep*v+round,aft-round,u),lerp(-.116,.828,v),pad);
      },9,14);
    }
    if(coarse)continue;
    // Chin glass, door reveal, two latches and a runner for the rear slider.
    window((u,v,pad)=>shell(side,lerp(-2.917+.20*(1-v),-2.21+.10*(1-v),u),
      lerp(-.74+.07*u,-.26+.062*u,v),pad),9,7);
    for(const [z,lean] of [[-2.09,.44],[-.957,0],[1.435,-.06]]){
      const pts=[-.79,-.5,-.11,.28,.65,.93].map(a=>shell(side,z+Math.max(0,a)*lean,a,.008));
      trim(body,seal,pts,.008);
    }
    for(const z of [-1.135,.33]){
      rod(body,seal,shell(side,z-.09,-.22,.016),shell(side,z+.09,-.22,.016),.022);
      rod(body,trimMetal,shell(side,z-.074,-.212,.036),shell(side,z+.07,-.212,.036),.012);
    }
    for(const a of [.916,-.79])trim(body,navy,[-.94,0,1,1.37,1.81].map(z=>shell(side,z,a,.012)),.012);
    trim(body,seal,[[-.477,-.17],[-.138,.13],[.26,.36],[.47,.43]].map(
      ([t,a])=>shell(side,-2.71+.62*t,a,.046)),.015);
    for(let i=0;i<7;i++){
      const z=2.09+.056*i;
      rod(body,navy,shell(side,z,.36,.008),shell(side,z+.027,.73,.008),.016);
    }
  }
}

// Tapered airfoils, including the swept fin and the two upturned tips.
function foil(parent,paint,stations) {
  mesh(parent,surface(stations.length-1,14,(u,v)=>{
    const [x,y,z,w,d,vertical]=stations[Math.round(u*(stations.length-1))];
    const a=v*tau;
    return vertical ? [x+d*sin(a),y,z-w*cos(a)] : [x,y+d*sin(a),z-w*cos(a)];
  },!stations[0][5] && stations.at(-1)[0]>0),paint);
}

function fittings(body,m,coarse) {
  const {coral,navy,ivory,seal,trimMetal,steel,goldPaint}=m;
  const fin=(paint,rows)=>foil(body,paint,rows.map(([y,z,w,d])=>[0,y,z,w,d,true]));
  fin(ivory,[[-.03,7.38,.13,.012],[.16,7.22,.23,.04],[.83,6.98,.475,.089],[1.83,7.35,.352,.063]]);
  fin(coral,[[1.83,7.35,.352,.063],[2.35,7.54,.28,.035],[2.39,7.56,.23,0]]);
  for(const s of [-1,1]){
    foil(body,navy,[[0,.59,5.22,.416,.068],[1.47*s,.635,5.36,.238,.04]]);
    foil(body,coral,[[1.47*s,.635,5.36,.238,.04],[1.61*s,.65,5.37,.22,.03],[1.64*s,.66,5.37,.216,0]]);
    ellipsoid(body,coral,[.372*s,1.076,.58],[.396,.378,1.26]);
    const rail=[[-2.49,-1.04],[-2.37,-1.21],[-2.08,-1.31],[-1.66,-1.325],[1.47,-1.325],[1.74,-1.275]];
    trim(body,navy,rail.map(([z,y])=>[1.035*s,y,z]),.056);
    for(const z of [-1.49,.89]) {
      const foot=[s*1.035,-1.29,z+.165], hinge=[s*.708,-.566,z];
      rod(body,navy,hinge,foot,.091,.058);
      if(!coarse){
        rod(body,trimMetal,foot,[s*1.02,-1.23,z+.15],.068,.063);
        ellipsoid(body,navy,hinge,[.136,.14,.182]);
        rod(body,steel,[s*1.035,-1.37,z-.12],[s*1.035,-1.37,z+.38],.035);
      }
    }
    if(coarse)continue;
    // Compressor intakes, grilles and open exhaust lips.
    ellipsoid(body,seal,[s*.43,1.18,-.39],[.269,.175,.205]);
    for(let j=-3;j<=3;j++){
      const dy=.04*j, half=.237*Math.sqrt(1-(dy/.171)**2);
      rod(body,steel,[s*.43-half,1.18+dy,-.549],[s*.43+half,1.18+dy,-.549],.009);
    }
    const pipe=(z,d=0)=>[s*(.42+.22*(z-1.15)),1.21+d+.12*(z-1.15),z];
    rod(body,steel,pipe(1.15),pipe(1.867),.216,.157,22);
    rod(body,trimMetal,pipe(1.78),pipe(1.876),.168,.168,22);
    rod(body,seal,pipe(1.876),pipe(1.879),.14,.14,22);
    for(let i=0;i<8;i++){
      const z=.14+i*.11;
      rod(body,seal,[s*.74,1.17,z],[s*.72,1.256,z+.029],.025);
    }
    rod(body,navy,[1.02*s,-1.005,-1.44],[1.02*s,-1.005,.824],.028);
    for(const z of [-1.44,.79])rod(body,navy,[1.02*s,-1.005,z],[s*.67,-.58,z],.026);
    ellipsoid(body,s===1?navy:coral,[s*1.637,.659,5.36],[.036,.04,.084]);
  }
  rod(body,steel,[0,.77,7.077],[.329,.77,7.077],.128,.102);
  rod(body,steel,[0,1,-.152],[0,1.91,-.182],.124,.077);
  if(coarse)return;
  // Swash plate, drive collar, cabin roof and cable fairing.
  ellipsoid(body,ivory,[0,.95,-.495],[.71,.217,.934]);
  for(const [y,r] of [[1.43,.22],[1.57,.238],[1.65,.168],[1.83,.191]]){
    rod(body,trimMetal,[0,y-.031,-.175],[0,y+.031,-.175],r,r,22);
  }
  for(const s of [-1,1]){
    rod(body,steel,[s*.268,1.12,-.337],[s*.183,1.546,-.264],.027);
    rod(body,ivory,[s*.085,.791,3.1],[s*.042,.893,6.67],.061,.031);
    rod(body,navy,[s*.684,-.238,-2.79],[s*.785,-.328,-2.94],.016);
    ellipsoid(body,trimMetal,[s*.785,-.323,-2.94],[.069,.048,.039]);
  }
  rod(body,navy,[0,-.714,-1.11],[0,-1.188,-1.03],.037,.012);
  rod(body,steel,[0,1.24,1.074],[0,1.748,1.31],.03,.009);
  ellipsoid(body,navy,[0,-.695,-2.106],[.186,.22,.219]);
  ellipsoid(body,glassLens(),[0,-.733,-2.26],[.132,.126,.086]);
  ellipsoid(body,coral,[0,2.40,7.571],[.051,.056,.076]);
  rod(body,goldPaint,[0,-.01,7.26],[0,-.27,7.67],.019,.016);
}

function glassLens(){return standard('#526978',.17,.43);}

// One rotor mesh per shaft. The translucent fan follows each blade behind
// its leading edge, approximating a short photographic exposure at speed.
function rotor(parent,tail,m) {
  const rotor=new THREE.Group(), n=tail?3:4, r=tail?tailRadius:mainRadius;
  rotor.name=tail?'尾桨':'主旋翼';
  rotor.position.set(...(tail?[.326,.77,7.077]:[0,1.902,-.18]));
  parent.add(rotor);
  const metal=new THREE.Group();
  rotor.add(metal);
  const blur=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true});
  const blades=new THREE.Group();
  rotor.add(blades);
  const onAxis=(x,y,z)=>tail?[y,z,x]:[x,y,z];
  const chord=tail?.095:.292;
  for(let i=0;i<n;i++){
    const a=i*tau/n;
    const pt=(u,v,w)=>onAxis(cos(a)*u+sin(a)*w,v,-sin(a)*u+cos(a)*w);
    const root=tail?.14:.67;
    rod(metal,m.steel,pt(.01,0,0),pt(root,0,0),tail?.041:.061,tail?.034:.071);
    if(!tail){
      rod(metal,m.trimMetal,pt(.20,-.315,-.046),pt(.398,-.032,-.059),.02);
      rod(metal,m.steel,pt(.29,0,-.138),pt(.8,.014,-.09),.027);
      ellipsoid(metal,m.trimMetal,pt(.436,0,0),[.095,.073,.087]);
    }
    const positions=[],rgba=[],idx=[];
    const sections=[[root/r,.52],[.68,.47],[.86,.465],[.93,.44],[.985,.41],[1,.19]];
    const sweep=tail?1.33:.54;
    for(const [j,[frac,width]] of sections.entries()){
      const d=frac*r, rise=tail?0:(d-root)*.024;
      const offset=(frac>.86?(frac-.86)**2*5.1:0)*(tail?.26:1);
      const col=new THREE.Color(j>=3?gold:j===2?'#a9b9bb':'#162433');
      const span=chord*width/d;
      const arc=[[-span,.60],[span,.51],[span+.015,.16],[span+sweep*.36,.082],[span+sweep,0]];
      for(const [k,[angle,alpha]] of arc.entries()){
        positions.push(...pt(d*cos(angle),rise,d*sin(angle)+offset));
        rgba.push(col.r,col.g,col.b,tail?alpha*.82:alpha);
        if(j&&k){
          const b=j*arc.length+k, p=b-arc.length;
          idx.push(p-1,b-1,b,p-1,b,p);
        }
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));
    g.setIndex(idx);
    mesh(blades,g,blur);
  }
  ellipsoid(metal,m.navy,[0,0,0],tail?[.077,.119,.119]:[.248,.131,.248]);
  batch(metal,false);
  batch(blades,false);
  return rotor;
}

export function helicopterModel(sky) {
  const group=new THREE.Group();
  group.name='鹭岛 01 · 低空观光直升机';
  const materials={paint:standard(0xffffff,.37,.15,{map:livery()}),
    glass:glassFinish(sky),coral:standard(orange,.34,.15),navy:standard(ink,.34,.15),
    ivory:standard(white,.34,.15),seal:standard('#111b21',.52,.18),
    steel:standard('#435565',.36,.68),trimMetal:standard('#b8c3c3',.35,.68),goldPaint:standard(gold,.34,.15)};
  const near = new THREE.Group(), far = new THREE.Group();
  group.add(near,far);
  cabin(near,materials);
  fittings(near,materials,false);
  batch(near);
  cabin(far,materials,true);
  fittings(far,materials,true);
  batch(far,false);
  const main=rotor(group,false,materials), tail=rotor(group,true,materials);
  return {group,main,tail,near,far};
}
