import * as THREE from 'three';
import { sedanLights } from './city-sedan.js';
import { projectedPixels } from './streaming/distance.js';

export const roadLightRange = 8200;
const nearEnter = 460, nearExit = 620;
const layout = {
  car: sedanLights,
  bus: [[5.43,.92,.65],[-5.47,1.01,.73]],
};

export function vehicleBrake(vehicle) {
  if (Number.isFinite(vehicle.brake)) {
    const hold = vehicle.queued ? .45 * (1 - THREE.MathUtils.smoothstep(vehicle.speed, .2, 2.6)) : 0;
    return Math.max(hold, THREE.MathUtils.clamp(vehicle.brake, 0, 1));
  }
  const slow = 1 - THREE.MathUtils.smoothstep(vehicle.speed, 1.5, 9);
  return vehicle.phase === 'dwell' ? .65 :
    vehicle.phase === 'signal' || vehicle.phase === 'approach' ? .2 + .65 * slow :
    vehicle.phase === 'following' ? .76 * slow : 0;
}

export function vehicleLightsArePaired(distance, wasPaired) {
  return distance < (wasPaired ? nearExit : nearEnter);
}

export function createRoadVehicleLights(group, darkness) {
  const position = new THREE.Vector3(), range = new THREE.Vector4();
  const viewportHeight = { value: 680 };
  const material = new THREE.ShaderMaterial({
    name: '道路车辆·方向灯光',
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), dusk: darkness, viewportHeight },
    fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 beam;
      attribute float share;
      uniform float dusk, viewportHeight;
      #ifdef FOG_EXP2
        uniform float fogDensity;
      #endif
      varying float power, rear;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
        vec2 toEye=cameraPosition.xz-position.xz;
        float facing=dot(beam.xy,toEye)/max(1.,length(toEye));
        float directed=smoothstep(-.05,.48,facing);
        float distance=length(mv.xyz);
        rear=beam.z;
        float lowLight=smoothstep(.02,.80,dusk);
        float head=.76*lowLight;
        float tail=.72*lowLight+(.31+.71*lowLight)*beam.w;
        power=mix(head,tail,rear)*directed*share*(1.-smoothstep(5400.,8200.,distance));
        #ifdef FOG_EXP2
          power*=exp(-.48*fogDensity*fogDensity*distance*distance);
        #endif
        float angular=.39*viewportHeight*projectionMatrix[1][1]/max(1.,-mv.z);
        float minimum=mix(1.55,2.45,lowLight)*mix(.78,1.,rear);
        gl_PointSize=clamp(angular,minimum,17.);
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying float power, rear;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1. || power<.001)discard;
        vec3 tint=mix(vec3(1.32,1.08,.76),vec3(2.9,.045,.014),rear);
        gl_FragColor=vec4(tint,power*(.76*exp(-r*5.)+.24*exp(-r*2.)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  function makeGeometry(capacity) {
    const result = new THREE.BufferGeometry();
    for (const [key, size] of [['position',3],['beam',4],['share',1]])
      result.setAttribute(key, new THREE.BufferAttribute(new Float32Array(capacity*size),size).setUsage(THREE.DynamicDrawUsage));
    return result;
  }
  let geometry = makeGeometry(1024);
  const dots = new THREE.Points(geometry, material);
  dots.name = '道路车辆 · 前灯与尾灯';
  dots.frustumCulled = false;
  dots.visible = false;
  dots.renderOrder = 5;
  let pairingScale = 1;
  const standardSeparation = projectedPixels(1.22, nearEnter, 55, 680);
  dots.onBeforeRender = (renderer, _scene, camera) => {
    viewportHeight.value = renderer.getCurrentViewport(range).w;
    if (camera.isPerspectiveCamera && Math.abs(camera.aspect - renderer.domElement.width / renderer.domElement.height) < .015)
      pairingScale = THREE.MathUtils.clamp(
        projectedPixels(1.22, nearEnter, camera.fov, renderer.domElement.height) / standardSeparation, .72, 1.65);
  };
  group.add(dots);
  let pairedVehicles = new Set(), nextPairedVehicles = new Set();
  let count = 0;
  function begin(vehicleCount) {
    const required = vehicleCount * 4;
    if (geometry.attributes.position.count < required) {
      geometry.dispose();
      dots.geometry = geometry = makeGeometry(2 ** Math.ceil(Math.log2(required)));
    }
    count = 0;
    nextPairedVehicles.clear();
  }
  function add(vehicle, vehicleMatrix, eye) {
    const { id, x, altitude, z, mode } = vehicle;
    const distance = eye ? Math.hypot(eye.x-x, (eye.y ?? altitude)-altitude, eye.z-z) : 0;
    if (distance >= roadLightRange) return;
    const screenDistance = distance / pairingScale;
    const paired = vehicleLightsArePaired(screenDistance, pairedVehicles.has(id));
    if (paired) nextPairedVehicles.add(id);
    const dx = vehicleMatrix.elements[0], dz = vehicleMatrix.elements[2];
    const length = Math.hypot(dx,dz) || 1;
    const edge = paired ? 1 - THREE.MathUtils.smoothstep(screenDistance,320,nearEnter) : 0;
    const ends = layout[mode==='bus' ? 'bus' : 'car'];
    const brake = vehicleBrake(vehicle);
    const { position: positions, beam, share } = geometry.attributes;
    for (let end=0; end<2; end++) {
      const [along, y, lateral] = ends[end];
      const sign = end===0 ? 1 : -1;
      const n = paired ? 2 : 1;
      for (let i=0; i<n; i++) {
        position.set(along,y,lateral*(i===0 ? -edge : edge)).applyMatrix4(vehicleMatrix);
        positions.setXYZ(count,position.x,position.y,position.z);
        beam.setXYZW(count,sign*dx/length,sign*dz/length,end,brake);
        share.setX(count,(vehicle.coverage??1)/n);
        count++;
      }
    }
  }
  function finish() {
    [pairedVehicles,nextPairedVehicles] = [nextPairedVehicles,pairedVehicles];
    dots.visible = count > 0;
    geometry.setDrawRange(0,count);
    for (const attr of Object.values(geometry.attributes)) {
      attr.clearUpdateRanges();
      if (!count) continue;
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate = true;
    }
  }
  return { begin, add, finish };
}
