import { aerialGLSL } from './daylight.js';
import clearanceGaps from './island-canopy-gaps.json' with { type:'json' };
import bayRoad from './streaming/bay-road.json' with { type: 'json' };
import { coastalGroves } from './coast/groves.js';
import { replacesLaneCanopy } from './gulangyu-lane-edges.js';
import { wetlandPlantingGap, hubianPlantingGap } from './parks/east/layout.js';
import { sportsReserved } from './sports/index.js';
import {hongshanTreeGap} from './parks/south/rail-layout.js';
import { succulentTreeGap } from './parks/south/succulents.js';
import { islandParkTreeGap } from './parks/island/layout.js';
import { islandOpenSand } from './gulangyu-coastal-ground.js';
import { inSignForeground } from './coast/huangcuo-sign-layout.js';
import { yunhaiTreeGap } from './parks/yunhai/layout.js';
import { nanhuPlantingGap } from './parks/nanhu/layout.js';
import * as THREE from 'three';
import { canopyPatch, inTerrace, nearTrail } from './parks/linhai/layout.js';
import { siliReserved } from './sili-layout.js';
import { airportWorksReserved } from './airport-layout.js';
import { landmarkReserved } from './scenery-landmarks.js';
import { oldTownReserved } from './old-town-layout.js';
import { hillDefaults, hillVertex } from './hill-light.js';
import { reliefGLSL } from './city-relief.js';
import { cloudShadowGLSL } from './clouds.js';
import { hubinTrees, plan as hubin } from './hubin-layout.js';

// The static and streamed sets use different quantization. Compare their
// final Float32 centres on the same one-metre grid, before writing a cell.
const stemKey=(x,z)=>Math.round(Math.fround(x))*65536+Math.round(Math.fround(z));
const clearedStems=new Set(clearanceGaps.map(([x,z])=>stemKey(x,z)));
export function clearedIslandStem(x,z) {
  return clearedStems.has(stemKey(x,z));
}

// Original canopy coordinates are signed 16-bit metre pairs.
const bayTreeGaps = new Set(bayRoad.canopyGaps?.map(([x,z]) => x*65536+z));

// The directional shadow camera is orthographic. Draw the projected
// crown there, not the quad facing the main viewer. Its shadow remains
// attached to the tree as the camera flies past or rolls. The same instance
// buffers and alpha atlas serve static groves and streamed courtyards.
const treeShape=`
  attribute vec3 treeCenter;
  attribute vec3 form;
  float spread(float shrub){
    return form.x*(.97+.19*fract(form.y*.373)+step(3.5,form.y)*.22+.16*shrub);
  }
`;

function canopyShadow(leaf) {
  return new THREE.ShaderMaterial({
    uniforms:{ uLeaf:leaf },
    colorWrite:false,
    vertexShader:`
      ${treeShape}
      varying vec2 st;
      varying vec2 radial;
      void main(){
        float shrub=step(7.5,form.y);
        float width=spread(shrub);
        float altitude=clamp(viewMatrix[1].z,0.,1.);
        float side=form.x*mix(.72,.48,shrub);
        float height=sqrt(mix(side*side,width*width,altitude*altitude));
        vec4 centre=modelViewMatrix*vec4(treeCenter+vec3(0.,form.x*mix(.65,.30,shrub),0.),1.);
        radial=vec2(position.x,position.y-.5);
        centre.xy+=radial*vec2(width,height);
        st=vec2((uv.x+mod(form.y,4.))*.25,.33+.67*uv.y);
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      uniform sampler2D uLeaf;
      varying vec2 st;
      varying vec2 radial;
      void main(){
        if(dot(radial,radial)>.248 || texture2D(uLeaf,st).a<.42)discard;
        gl_FragColor=vec4(1.);
      }`,
  });
}

// These positions were sampled from the optical tree cover and cleared of streets and footprints.
// Distant individual crowns use a depth-tested cutout; nearby palms and large banyans remain meshes.
function sampleGroves(geo, packed, islandCover, bankTrees, frame, obstacles, plantings, roadVegetationBlocked) {
  const tileSize = 2050,
    cells = new Map();
  function place(x,y,z,size,form,shade) {
    if(clearedIslandStem(x,z))return;
    const cell=Math.floor(x/tileSize)+','+Math.floor(z/tileSize);
    if(!cells.has(cell)) cells.set(cell,{p:[],v:[]});
    const n=cells.get(cell);
    n.p.push(x,y,z);
    n.v.push(size,form,shade);
  }
  const patch=geo.bounds.gulangyuDetail;
  const cityTrees=hubin.groves.flatMap(([x,z,h],i)=>[x,z,(i%4)*256+Math.round(h*8)]);
  cityTrees.push(...coastalGroves());
  const planted=hubinTrees.filter(tree=>!tree[3]).flatMap(([x,z,scale],i)=>[x,z,(i%4)*256+Math.round(scale*53)]);
  for (const locations of [packed,islandCover,bankTrees,cityTrees,planted]) for (let i = 0; i < locations.length; i += 3) {
    const x = locations[i],
      z = locations[i + 1],
      bits = locations[i + 2],
      size = (bits & 255) / 8;
    const island = locations === islandCover;
    if (locations === packed && bayTreeGaps.has(x*65536+z)) continue;
    // Two optical canopy samples fall on the station carriageway in the
    // 2025-03-20 orthophoto. Keep the median-edge sample at -1313,1219.
    if (locations === packed && ((x === -1311 && z === 1213) || (x === -1284 && z === 1191))) continue;
    if ((bits & 16384) || (island && (islandOpenSand(x,z) || replacesLaneCanopy(x,z))) || (!island && x>=patch.xmin && x<=patch.xmax && z>=patch.zmin && z<=patch.zmax)) continue;
    const wet=locations===bankTrees || locations===cityTrees || locations===planted ? geo.waterAt(x,z)!==undefined : geo.coverAt(x,z)===0;
    if (sportsReserved(x,z) || wetlandPlantingGap(x,z) || hubianPlantingGap(x,z) || hongshanTreeGap(x,z) || succulentTreeGap(x,z) || islandParkTreeGap(x,z) || yunhaiTreeGap(x,z) || nanhuPlantingGap(x,z) || canopyPatch(x,z) || inTerrace(x,z) || nearTrail(x,z) || airportWorksReserved(frame,x,z) || (locations!==planted && landmarkReserved(x,z)) || oldTownReserved(x,z) || siliReserved(x,z) || wet
        || (locations !== planted && roadVegetationBlocked(x, z, Math.min(5, size * .30)))
        || obstacles.heightAt(x,z)>geo.heightAt(x,z)+2) continue;
    const h = geo.heightAt(x, z),
      se = Math.abs((Math.sin(x * 17.17 + z * 0.914) * 7819.13) % 1);
    const dx = (geo.heightAt(x + 25, z) - geo.heightAt(x - 25, z)) * 0.02,
      dz = (geo.heightAt(x, z + 25) - geo.heightAt(x, z - 25)) * 0.02;
    const slope = Math.min(1, Math.max(0, (0.29 + 0.88 * dx - 0.44 * dz) / Math.hypot(1, dx, dz)));
    // On the main island the horizon field supplies the moving solar
    // direction. Retain the old tone outside its low-altitude blend.
    const blend=h>23 && geo.inXiamen?.(x,z) ? THREE.MathUtils.smoothstep(h,23,70) : 0;
    const tone=slope+blend*(.31-slope);
    const lowPlanting=inSignForeground(x,z);
    const form=lowPlanting ? 8+(bits>>8)%4 : (bits>>8)+(island?4:0);
    place(x,h,z,lowPlanting?Math.min(4.5,size):size,form,(island ? .37 : .24) + .28*tone + .13*se);
  }
  for(const planting of plantings) place(...planting);
  return cells;
}

export function addGroves(parent, geo, trees, islandCover, atlas, darkness, frame, obstacles, plantings, roadVegetationBlocked, relief) {
  const cells = trees.cells ?? sampleGroves(geo, trees.packed, islandCover, trees.banks,
    frame, obstacles, plantings, roadVegetationBlocked);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  const uniform = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uLeaf: { value: null }, uDark: { value: 0 } },
  ]);
  uniform.uDark = darkness;
  uniform.uLeaf.value = atlas;
  Object.assign(uniform,relief);
  uniform.coverageSamples = { value: false };
  const shader = new THREE.ShaderMaterial({
    uniforms: uniform,
    fog: true,
    alphaToCoverage: true,
    // Coverage selects MSAA samples. Keep their opaque destination alpha so
    // the compositor cannot blend the resolved crown against the page again.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.MaxEquation,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    side: THREE.DoubleSide,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      ${cloudShadowGLSL}
      ${reliefGLSL}
      ${hillVertex}
      ${aerialGLSL}
      uniform float airMist;
      ${treeShape}
      varying vec2 sampleUV;varying float shade;varying float above;varying float eyeDistance;
      varying vec2 crownPosition;varying vec3 crownLight;varying float leafTone;
      varying vec3 hillTint; varying vec4 leafAir;
      void main(){
        vec3 cam=normalize(cameraPosition-treeCenter);
        above=clamp(cam.y,0.,1.);
        float shrub=step(7.5,form.y);
        // Viewed from above, project the crown around its centre. Looking
        // across the street, let the existing trunk meet the planting point.
        float cap=smoothstep(.27,.91,above);
        float width=spread(shrub);
        float height=mix(form.x*mix(1.04,.60,shrub),width*.93,cap);
        float lift=mix(mix(.42,.23,shrub),mix(.64,.31,shrub),cap);
        vec3 center=treeCenter+vec3(0.,lift*form.x,0.);
        vec4 mvPosition=modelViewMatrix*vec4(center,1.);
        // Camera roll should not rotate the tree off its foot. At the
        // zenith up is undefined, so use a stable screen-space tangent.
        vec2 axis=viewMatrix[1].xy;
        // Use projected world up directly. Some drivers return a half turn
        // for atan(-0., positive), inverting every tree in a level camera.
        vec2 up=dot(axis,axis)>.0001?normalize(axis):vec2(0.,1.);
        if(above>.80){
          float turn=acos(clamp(up.y,-1.,1.))*(1.-smoothstep(.80,1.,above));
          up=vec2(up.x<0.?-sin(turn):sin(turn),cos(turn));
        }
        vec2 right=vec2(up.y,-up.x);
        // The atlas has a transparent margin below the trunk.
        float anchor=mix(mix(.48,.40,shrub),.50,cap);
        mvPosition.xy+=right*position.x*width+up*(position.y-anchor)*height;
        float clip=mix(.32*shrub,.365,cap);
        sampleUV=vec2((uv.x+mod(form.y,4.))*.25,clip+(1.-clip)*uv.y);
        crownPosition=vec2(position.x*2.,(position.y-.5)*mix(2.95,2.,cap)-.56*(1.-cap)*(1.-shrub));
        vec3 sun=mat3(viewMatrix)*airSun;
        crownLight=vec3(dot(sun.xy,right),dot(sun.xy,up),sun.z)*smoothstep(.0,.18,airSun.y);
        vec3 canopy=treeCenter+vec3(0.,form.x*.65,0.);
        float shelter=blockShelter(canopy);
        leafTone=fract(dot(treeCenter.xz,vec2(.3819,.7183))+.16*form.x);
        float beam=directSunAt(canopy);
        float sunlight=beam*(1.-.83*overcast());
        crownLight*=(1.-.92*shelter)*mix(.23,1.,sunlight);
        float warm=1.-smoothstep(.045,.45,airSun.y);
        float facing=smoothstep(-.58,.62,dot(normalize(cameraPosition-canopy),airSun));
        float evening=warm*smoothstep(-.03,.09,airSun.y)*sunlight;
        // Direct light warms the outer leaves. The undersides borrow their
        // blue-green fill from the sky. Unlit crowns recede with their hill.
        leafAir=coastalAir(canopy-cameraPosition,airSun,airMist);

        shade=form.z*mix(.76,1.19,beam)*(1.-.39*shelter);
        hillTint=vec3(1.);
        if(hillForm.x>0.){
          vec3 slope=hillExposure(airSun);
          // Keep the solar key and broad hillside shading in agreement;
          // cloud diffusion suppresses contrasts without reversing them.
          float key=sunlight;
          float light=1.+key*(.91*slope.x-.35*slope.z)+.23*slope.y;
          float dry=clamp(.48+.48*slope.y+.17*hillForm.z,0.,1.);
          // Broad stands share soil moisture and exposure. Two scales in
          // world metres keep related crowns together across cell borders.
          vec2 stand=treeCenter.xz+vec2(.34,-.75)*treeCenter.y;
          float grove=sin(.038*stand.x+.9*sin(.052*stand.y))*
                      cos(dot(stand,vec2(.016,.029)))+.43*sin(dot(stand,vec2(.10,-.075)));
          dry=clamp(dry+.21*grove+.15*(leafTone-.5),0.,1.);
          vec3 tint=mix(vec3(.48,.73,.93),vec3(1.14,1.06,.78),dry);
          tint*=.99+.096*grove;
          hillTint=mix(vec3(1.),tint,hillForm.x)*max(.39,light);
          crownLight*=1.-.86*slope.z;
        }
        vec3 tint=mix(vec3(.78,.92,1.11),vec3(.94,.99,1.02),sunlight);
        hillTint*=mix(vec3(1.),tint,smoothstep(-.09,.015,airSun.y));
        hillTint*=mix(vec3(1.),vec3(1.28,.915,.69),evening*(.39+.61*facing));
        eyeDistance=-mvPosition.z;
        gl_Position=projectionMatrix*mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uLeaf;uniform float uDark;uniform bool coverageSamples;
      varying vec2 sampleUV;varying float shade;varying float above;varying float eyeDistance;
      varying vec2 crownPosition;varying vec3 crownLight;varying float leafTone;
      varying vec3 hillTint; varying vec4 leafAir;
      void main(){
        #include <logdepthbuf_fragment>
        vec4 tree=texture2D(uLeaf,sampleUV);
        float r2=dot(crownPosition,crownPosition);
        float cap=smoothstep(.38,.92,above);
        float edge=1.-smoothstep(.81,1.08,r2);
        float alpha=tree.a*mix(smoothstep(-.06,.035,sampleUV.y),edge,cap);
        float width=max(fwidth(alpha),.001);
        float coverage=coverageSamples?smoothstep(.36-width*.65,.36+width*.65,alpha):step(.36,alpha);
        // Luminance and coverage encode the clumps within each sprite.
        // Sample the sunward neighbour before the alpha discard so the
        // mip derivatives are defined along the outside of a crown too.
        vec2 delta=vec2(.007,.021)*crownLight.xy;
        float reach=1.-smoothstep(270.,1150.,eyeDistance);
        vec2 sunward=sampleUV+delta*reach;
        vec4 nextLeaf=texture2D(uLeaf,sunward);
        if(floor(4.*sunward.x)!=floor(4.*sampleUV.x))nextLeaf=vec4(0.);
        float relief=clamp((tree.g-nextLeaf.g)*3.2+(tree.a-nextLeaf.a)*.36,-.32,.43);
        if(coverage<.01)discard;
        vec3 sky=mix(vec3(.88,1.015,.92),vec3(.14,.21,.23),uDark);
        float farCrown=smoothstep(420.,1800.,eyeDistance);
        vec3 normal=vec3(crownPosition,sqrt(max(0.,1.-r2)));
        float key=max(0.,dot(crownLight,normal))*(1.-smoothstep(.77,1.14,r2));
        // Keep the broad wooded slopes connected as the crown texture
        // minifies. Darken the underside, retaining the sun-facing edge.
        vec3 softLeaf=mix(tree.rgb,vec3(.081,.119,.069),.67*farCrown);
        float topLight=1.-.34*smoothstep(155.,710.,eyeDistance)*cap;
        // Vary the leaf tone per stem, never with the camera or clock.
        vec3 tint=mix(vec3(.65,.88,.91),vec3(1.03,1.08,.84),leafTone);
        float underside=smoothstep(-.95,.36,crownPosition.y);
        float ambient=mix(.59,1.05,underside)*(1.-.20*smoothstep(.53,1.,r2));
        softLeaf*=topLight*mix(tint*ambient,vec3(1.),max(farCrown,uDark));
        float rim=max(0.,tree.a-nextLeaf.a)*max(0.,-crownLight.z);
        float flecks=relief*reach*(.46+.54*key);
        vec3 lighting=mix(vec3(.79,.86,.90),vec3(1.42,1.31,1.08),key);
        lighting*=1.+flecks;
        lighting+=vec3(.67,.65,.24)*rim*reach;
        gl_FragColor=vec4(softLeaf*shade*sky*lighting*hillTint*leafAir.a+leafAir.rgb,coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  shader.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    const multisampled = target ? target.samples > 1 : renderer.capabilities.samples > 1;
    if (uniform.coverageSamples.value !== multisampled) {
      uniform.coverageSamples.value = multisampled;
      shader.uniformsNeedUpdate = true;
    }
  };
  Object.assign(shader.defaultAttributeValues,hillDefaults);
  shader.userData.cloudFoliage = true;
  const shadow=canopyShadow(uniform.uLeaf);
  shader.userData.canopyShadow=shadow;
  shader.addEventListener('dispose',()=>shadow.dispose());
  for (const data of cells.values()) addGroveCell(parent,shader,data,undefined,geo.attachHills);
  return shader;
}

// Streamed compounds own only their instance buffers. The atlas and shader
// stay with the world when the camera travels to another neighbourhood.
export function addGroveCell(parent,shader,data,name='山坡与庭院 · 树冠',attachHills) {
  if (!data.p.length) return;
  const positions = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0],
    uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 3, 1, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const centers = new THREE.InstancedBufferAttribute(new Float32Array(data.p), 3);
  geometry.setAttribute('treeCenter', centers);
  attachHills?.(geometry, centers);
  geometry.setAttribute('form', new THREE.InstancedBufferAttribute(new Float32Array(data.v), 3));
  geometry.instanceCount = data.p.length / 3;
  geometry.boundingBox = new THREE.Box3().setFromBufferAttribute(centers);
  geometry.boundingBox.expandByScalar(30);
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(geometry, shader);
  mesh.name = name;
  if(shader.userData?.canopyShadow){
    mesh.castShadow=true;
    mesh.customDepthMaterial=shader.userData.canopyShadow;
  }
  parent.add(mesh);
}
