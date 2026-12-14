import {
  AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, UniformsLib, UniformsUtils,
} from 'three';

export const vesselLightSectors = Object.freeze({
  port: [-56.25,56.25],
  starboard: [56.25,56.25],
  mast: [0,112.5],
  stern: [180,67.5],
  all: [0,180],
});

const modes = new Set(['power-underway','sail-underway','anchored','berthed','boarding']);
const colors = {port:'#ff252a',starboard:'#21e579',white:'#f5f6eb',cabin:'#ffc98a',work:'#ffc288'};
const nauticalMile = 1852;
const point = (name, at, sector, color, miles, radius, gain=1) =>
  ({name, at, sector, color, range:miles*nauticalMile, radius, gain});

export function vesselFixturePositions({type,length,beam,deck,height,lightingLayout}) {
  if (type==='cargo') return {
    fore:[0,deck+12.16,-length*.423],
    aft:[0,height+.19,length*.343],
    sides:[beam*.507,deck+2.18,-length*.366],
    stern:[0,deck+.89,length*.5+.13],
    anchorFore:[0,deck+12.33,-length*.423],
    anchorAft:[0,deck+7.32,length*.46],
  };
  if (type==='sailboat') return {
    fore:[0,height+.07,-.72],
    sides:[beam*.264,.73,-length*.367],
    stern:[0,.64,length*.5+.025],
    anchorFore:[0,height+.09,-.72],
  };
  const legacy=lightingLayout==='legacy-ferry';
  const fore=[0,height+.14,legacy?-3.93:-8.62];
  return {
    fore,
    sides:[legacy?4.12:beam*.438,legacy?7.93:7.38,legacy?-2.9:-7.74],
    stern:[0,(legacy?2.45:2.20),legacy?15.08:length*.5+.05],
    anchorFore:[fore[0],fore[1]+.10,fore[2]],
  };
}

function lengthRanges(length) {
  if (length>=50) return [6,3,3];
  if (length>=12) return [length>=20?5:3,2,2];
  return [2,1,2];
}

function passengerWorkLights(model, boarding) {
  const {beam,length,lightingLayout}=model;
  const legacy=lightingLayout==='legacy-ferry';
  const lamps=[];
  const fractions=boarding?[-.28,-.12,.03,.18,.32,.40]:[-.20,.03,.27];
  for(const side of [-1,1]) {
    for(const [i,fraction] of fractions.entries()) {
      const aft=fraction>.29;
      const x=beam*(aft?.418:.457)*side;
      const y=aft?(legacy?5.12:4.66):(legacy?3.22:2.89);
      lamps.push(point('cabin-'+side+'-'+i,[x,y,length*fraction],'all','cabin',1.05,boarding?.29:.24,boarding?.57:.25));
    }
  }
  return lamps;
}

export function vesselLightPlan(model, mode) {
  if (!modes.has(mode)) throw new RangeError('Unknown vessel lighting mode');
  const {type,length,beam,deck}=model;
  const fixture=vesselFixturePositions(model);
  const [mastRange,sideRange,whiteRange]=lengthRanges(length);
  const navRadius=type==='cargo'?1.10:type==='passenger'?.51:.22;
  if(mode==='berthed' && type==='cargo'){
    // Low-level deckhouse windows, shared by both hull LODs. A moored
    // freighter no longer shows the moving ship's navigation sectors.
    const windows=[];
    for(const side of [-1,1])for(const offset of [-.023,.023]){
      windows.push(point('deckhouse-'+side+'-'+offset,
        [side*(beam*.35+.04),deck+5.86,length*(.343+offset)],'all','cabin',.64,.42,.35));
    }
    return windows;
  }
  if (mode==='berthed' || mode==='boarding') {
    return type==='passenger'?passengerWorkLights(model,mode==='boarding'):[];
  }
  if (mode==='anchored') {
    const lamps=[point('anchor-fore',fixture.anchorFore,'all','white',whiteRange,navRadius)];
    if (length>=50) lamps.push(point('anchor-aft',fixture.anchorAft,'all','white',whiteRange,navRadius));
    if (length>=100) for (const side of [-1,1]) {
      for (const [i,z] of [-.365,.29,.45].entries()) {
        lamps.push(point('deck-work-'+side+'-'+i,
          [beam*.39*side,deck+1.05,length*z],'all','work',1.1,.89,.45));
      }
    }
    return lamps;
  }
  if (mode==='sail-underway' && type!=='sailboat') throw new RangeError('Only sailboats can show sail-underway lights');
  const [x,y,z]=fixture.sides;
  const lamps=[
    point('port',[-x,y,z],'port','port',sideRange,navRadius),
    point('starboard',[x,y,z],'starboard','starboard',sideRange,navRadius),
    point('stern',fixture.stern,'stern','white',whiteRange,navRadius*.92),
  ];
  if (mode==='power-underway') {
    lamps.push(point('mast-fore',fixture.fore,'mast','white',mastRange,navRadius*1.15));
    if (length>=50) lamps.push(point('mast-aft',fixture.aft,'mast','white',mastRange,navRadius*1.15));
  }
  return lamps;
}

function lampGeometry(lights, underSail) {
  const positions=[], tints=[], sectors=[], appearance=[];
  for(const lamp of lights) {
    positions.push(...lamp.at);
    const {r,g,b}=new Color(colors[lamp.color]);
    tints.push(r,g,b);
    const [centre,half]=vesselLightSectors[lamp.sector];
    const work=lamp.color==='cabin' || lamp.color==='work';
    sectors.push(centre,half,work?0:underSail?2:1);
    appearance.push(lamp.radius,lamp.range,lamp.gain);
  }
  const geometry=new BufferGeometry();
  for(const [name,values] of [
    ['position',positions],['color',tints],['lightSector',sectors],['lightAppearance',appearance],
  ]) geometry.setAttribute(name,new Float32BufferAttribute(values,3));
  if(lights.length) geometry.computeBoundingSphere();
  return geometry;
}

function sectorMaterial() {
  const material=new ShaderMaterial({
    vertexColors:true, transparent:true, fog:true, depthTest:true, depthWrite:false,
    blending:AdditiveBlending, toneMapped:false,
    uniforms:{...UniformsUtils.clone(UniformsLib.fog), dusk:{value:0}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 lightSector;
      attribute vec3 lightAppearance;
      uniform float dusk;
      varying vec3 tint;
      varying float alpha;
      #ifdef FOG_EXP2
      uniform float fogDensity;
      #endif
      void main() {
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>

        // Use the ship's centreline for bearing. The lamp itself keeps its
        // mesh position and its own depth, including when the ship heels.
        vec3 eye=-modelViewMatrix[3].xyz;
        vec3 local=vec3(dot(eye,normalize(modelViewMatrix[0].xyz)),
          dot(eye,normalize(modelViewMatrix[1].xyz)),dot(eye,normalize(modelViewMatrix[2].xyz)));
        float bearing=degrees(atan(local.x,-local.z));
        float delta=abs(mod(bearing-lightSector.x+540.,360.)-180.);
        float halfWidth=lightSector.y;
        float azimuth=halfWidth>=180.?1.:1.-smoothstep(halfWidth-1.5,halfWidth+1.5,delta);
        float elevation=degrees(atan(abs(local.y),max(length(local.xz),.001)));
        float installed=lightSector.z>1.5?25.:7.5;
        float vertical=1.-.4*smoothstep(5.,installed,elevation);
        vertical*=1.-smoothstep(installed,lightSector.z>1.5?52.:40.,elevation);

        float distanceToLight=length(mv.xyz);
        bool work=lightSector.z<.5;
        float range=1.-smoothstep(.63*lightAppearance.y,lightAppearance.y,distanceToLight);
        float night=smoothstep(.12,.43,dusk);
        float cameraDepth=max(1.,-mv.z);
        float halo=lightAppearance.x*810./cameraDepth;
        gl_PointSize=clamp(halo+(work?1.45:2.65)*night,1.,work?10.:16.);
        tint=color;
        alpha=night*lightAppearance.z*range*(work?1.:azimuth*vertical);
        #ifdef FOG_EXP2
        alpha*=exp(-fogDensity*fogDensity*cameraDepth*cameraDepth);
        #endif
      }`,
    fragmentShader:`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 tint;
      varying float alpha;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1. || alpha<.008)discard;
        float core=exp(-13.*r);
        gl_FragColor=vec4(tint*(.5+1.3*core),alpha*exp(-3.5*r));
        #include <colorspace_fragment>
      }`,
  });
  material.name='船舶分扇区号灯';
  return material;
}

// A controller belongs to one factory. Each state caches one point batch per
// physical layout, and swapping state never duplicates or re-parents a vessel.
export function createVesselLightController() {
  const material=sectorMaterial();
  const templates=new Map(), attached=new WeakMap();
  return function setLighting(ship,{mode,darkness}) {
    if (!modes.has(mode)) throw new RangeError('Unknown vessel lighting mode');
    if (!Number.isFinite(darkness)) throw new RangeError('Invalid vessel darkness');
    let display=attached.get(ship);
    if (!display || display.userData.mode!==mode) {
      const model=ship.userData.vessel;
      if(!model || !['cargo','passenger','sailboat'].includes(model.type)) throw new RangeError('Missing vessel metadata');
      const {type,length,beam,deck,height,lightingLayout='factory'}=model;
      const key=[type,length,beam,deck,height,lightingLayout,mode].join('/');
      let geometry=templates.get(key);
      if(!geometry) {
        geometry=lampGeometry(vesselLightPlan(model,mode),mode==='sail-underway');
        templates.set(key,geometry);
      }
      if (!display) {
        display=new Points(geometry,material);
        display.name='船舶号灯与靠泊照明';
        display.renderOrder=5;
        display.onBeforeRender=()=>{
          material.uniforms.dusk.value=display.userData.darkness;
          material.uniformsNeedUpdate=true;
        };
        attached.set(ship,display);
        ship.add(display);
      } else display.geometry=geometry;
      display.userData.mode=mode;
    }
    display.userData.darkness=Math.max(0,Math.min(darkness,1));
    display.visible=darkness>.12 && display.geometry.attributes.position.count>0;
  };
}
