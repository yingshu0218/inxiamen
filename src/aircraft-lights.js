import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, MathUtils,
  Matrix4, Points, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4,
} from 'three';
import { projectedPixels } from './streaming/distance.js';

const { smoothstep } = MathUtils;
const nav = 'position', beacon = 'beacon', strobe = 'strobe';
const runwayPhases = new Set(['runway', 'rotation', 'rollout']);
const red = 0xff3426, green = 0x29f787, white = 0xf0f6ff;

function lamp(kind, color, at, facing, flex = 0) {
  return { kind, color: new Color(color), at: new Vector3(...at), facing, flex };
}

function wingLights(position, flash, aft, flex = 0) {
  return [-1, 1].flatMap(side => {
    const point = ([x, y, z]) => [side * x, y, z];
    const lamps = [
      lamp(nav, side < 0 ? red : green, point(position), side < 0 ? 'port' : 'starboard', flex),
      lamp(strobe, white, point(flash), 'wing', flex),
    ];
    if (aft) lamps.push(lamp(nav, white, point(aft), 'aft', flex));
    return lamps;
  });
}

export const aircraftLightProfiles = {
  dreamliner: {
    span: 60.12,
    period: { beacon: 1.30, strobe: 1.20 },
    lamps: [
      ...wingLights([27.54, 2.075, 7.25], [27.71, 2.085, 7.43], [27.62, 2.12, 9.26], 1.79),
      lamp(nav, white, [0, .75, 30.68], 'aft'),
      lamp(strobe, white, [0, 1.03, 30.68], 'aft'),
      lamp(beacon, red, [0, 3.22, -19.45], 'upper'),
      lamp(beacon, red, [0, -3.06, -12.72], 'lower'),
    ],
  },
  trafficJet: {
    span: 43,
    period: { beacon: 1.30, strobe: 1.20 },
    lamps: [
      ...wingLights([21.49, 1.85, 6.97], [21.53, 1.94, 7.06], [21.43, 3.03, 7.51]),
      lamp(nav, white, [0, .9, 22.04], 'aft'),
      lamp(strobe, white, [0, 1.11, 22.04], 'aft'),
      lamp(beacon, red, [0, 2.34, -9], 'upper'),
      lamp(beacon, red, [0, -2.34, -8], 'lower'),
    ],
  },
  helicopter: {
    span: 10.92,
    period: { beacon: 1.32, strobe: 1.13 },
    lamps: [
      lamp(nav, red, [-1.65, .66, 5.36], 'port'),
      lamp(nav, green, [1.65, .66, 5.36], 'starboard'),
      lamp(nav, white, [0, .78, 7.455], 'aft'),
      lamp(beacon, red, [0, 2.449, 7.571], 'upper'),
      lamp(strobe, white, [0, -.87, .34], 'lower'),
    ],
  },
  touring: {
    span: 10.58,
    stopsOnRunway: true,
    period: { beacon: 1.38, strobe: 1.10 },
    lamps: [
      ...wingLights([5.30, 1.15, -.105], [5.30, 1.158, .022]),
      lamp(nav, white, [0, .225, 4.499], 'aft'),
      lamp(beacon, red, [0, 1.745, 3.94], 'upper'),
    ],
  },
};

export function aircraftLightPhase(id) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) / 4294967296;
}

export function aircraftLightState(flight, profile) {
  const parked = flight.arrived || flight.phase === 'parked';
  return {
    position: !parked || !!profile?.stopsOnRunway,
    beacon: !parked,
    strobe: !parked && (!flight.grounded || runwayPhases.has(flight.phase)),
  };
}

export function aircraftLightPulse(kind, profile, seconds, phase) {
  if (kind === nav) return 1;
  const period = profile.period[kind];
  const width = kind === beacon ? .125 : .09;
  const elapsed = (seconds + (phase + (kind === strobe ? .37 : 0)) * period) % period;
  return smoothstep(elapsed, 0, .012) * (1 - smoothstep(elapsed, width * .62, width));
}

export function aircraftLightSector(facing, toEye) {
  const length = Math.max(.001, toEye.length());
  if (facing === 'upper' || facing === 'lower')
    return smoothstep((facing === 'upper' ? toEye.y : -toEye.y) / length, -.15, .12);
  if (facing === 'wing') return 1;
  const heading = Math.atan2(toEye.x, -toEye.z) * MathUtils.RAD2DEG;
  if (facing === 'aft') return smoothstep(Math.abs(heading), 106, 114);
  const bearing = facing === 'port' ? -heading : heading;
  return smoothstep(bearing, -4, 3) * (1 - smoothstep(bearing, 106, 114));
}

// The centre of every point is on its own lamp, using the regular scene depth.
export function createAircraftLights(scene) {
  const viewport = new Vector4();
  const material = new ShaderMaterial({
    name: '飞机 · 航行灯与防撞灯',
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), viewportHeight: { value: 680 } },
    fog: true,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tint;
      attribute vec3 optics;
      uniform float viewportHeight;
      #ifdef FOG_EXP2
      uniform float fogDensity;
      #endif
      varying vec3 lightColor;
      varying float power;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
        float range=length(mv.xyz);
        power=optics.x;
        #ifdef FOG_EXP2
          power*=exp(-fogDensity*fogDensity*range*range);
        #endif
        float pixels=optics.y*viewportHeight*projectionMatrix[1][1]/(2.*max(1.,-mv.z));
        gl_PointSize=clamp(pixels,optics.z,9.);
        lightColor=tint;
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 lightColor;
      varying float power;
      void main(){
        #include <logdepthbuf_fragment>
        float radius=length(2.*gl_PointCoord-1.);
        if(radius>=1. || power<.004)discard;
        float falloff=(1.-smoothstep(.55,1.,radius))*(.82*exp(-10.*radius*radius)+.18*exp(-4.*radius*radius));
        gl_FragColor=vec4(lightColor,power*falloff);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  function makeGeometry(capacity) {
    const geometry = new BufferGeometry();
    for (const key of ['position', 'tint', 'optics']) {
      geometry.setAttribute(key, new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage));
    }
    return geometry;
  }
  const dots = new Points(makeGeometry(64), material);
  dots.name = '飞机 · 航行灯与防撞灯';
  dots.visible = false;
  dots.frustumCulled = false;
  dots.renderOrder = 5;
  dots.onBeforeRender = renderer => {
    material.uniforms.viewportHeight.value = renderer.getCurrentViewport(viewport).w;
    material.uniformsNeedUpdate = true;
  };
  scene.add(dots);

  const world = new Vector3(), local = new Vector3(), eye = new Vector3(), localEye = new Vector3();
  const inverse = new Matrix4();
  let count = 0, fov = 55, height = 680, clock = 0, night = 0;

  function begin(camera, pixels, seconds, darkness, aircraftCount) {
    count = 0;
    // Ten lamps is the largest profile. Allocate only when the fleet grows.
    const required = 10 * aircraftCount;
    if (dots.geometry.attributes.position.count < required) {
      dots.geometry.dispose();
      dots.geometry = makeGeometry(2 ** Math.ceil(Math.log2(required)));
    }
    eye.copy(camera.position);
    fov = camera.getEffectiveFOV();
    height = pixels;
    clock = seconds;
    night = darkness;
  }

  function add(body, profile, flight, phase, flex = 0) {
    if (!body.visible) return;
    body.updateWorldMatrix(true, false);
    const distance = world.setFromMatrixPosition(body.matrixWorld).distanceTo(eye);
    if (distance > 14000) return;
    const span = projectedPixels(profile.span, distance, fov, height);
    // Taper unresolved aircraft. This leaves bright brief strobes visible farther
    // than the position lamps and avoids summing several full-size points.
    const scale = smoothstep(span, 1.0, 5.0) * (1 - smoothstep(distance, 9800, 14000));
    if (!scale) return;
    localEye.copy(eye).applyMatrix4(inverse.copy(body.matrixWorld).invert());
    const shown = aircraftLightState(flight, profile);
    const { position, tint, optics } = dots.geometry.attributes;
    for (const light of profile.lamps) {
      if (!shown[light.kind]) continue;
      const pulse = aircraftLightPulse(light.kind, profile, clock, phase);
      if (!pulse) continue;
      local.copy(light.at);
      local.y += light.flex * flex;
      const sector = aircraftLightSector(light.facing, localEye);
      const isFlash = light.kind === strobe;
      const isBeacon = light.kind === beacon;
      const brightness = isFlash ? .72 + .24 * night : isBeacon ? .45 + .47 * night : .24 + .56 * night;
      const lod = isFlash ? scale : scale * smoothstep(span, 1.7, 7);
      const power = pulse * sector * brightness * lod;
      if (power < .01) continue;
      world.copy(local).applyMatrix4(body.matrixWorld);
      position.setXYZ(count, world.x, world.y, world.z);
      tint.setXYZ(count, light.color.r, light.color.g, light.color.b);
      optics.setXYZ(count, power, isFlash ? .57 : isBeacon ? .39 : .25, isFlash ? 3.2 : 2.4);
      count++;
    }
  }

  function finish() {
    dots.visible = count > 0;
    dots.geometry.setDrawRange(0, count);
    for (const attr of Object.values(dots.geometry.attributes)) {
      attr.clearUpdateRanges();
      if (!count) continue;
      attr.addUpdateRange(0, count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  return { begin, add, finish };
}

// Observer models share the geometry definition for the extremities.
export function trafficLightProfile({span,length,nav:position,tip,radius}){
  const [x,y,z]=position;
  return {span,period:{beacon:1.30,strobe:1.20},lamps:[
    ...wingLights(position,[x+.06,y+.09,z+.12],tip),
    lamp(nav,white,[0,.82,length/2+.03],'aft'),
    lamp(strobe,white,[0,.99,length/2+.03],'aft'),
    lamp(beacon,red,[0,radius+.03,-8],'upper'),
    lamp(beacon,red,[0,-radius-.03,-7],'lower'),
  ]};
}
