import * as THREE from 'three';

const {clamp}=THREE.MathUtils;

// A repeatable directional wave spectrum. Interpolated, mipmapped slopes keep the
// silhouette of the sunset reflection soft all the way to the horizon.
export function waterSlopes() {
  const n = 256,
    data = new Uint8Array(n * n * 4),
    waves = [];
  let seed = 719;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 39; i++) {
    const frequency = 1.8 + Math.pow(random(), 1.6) * 31,
      az = -0.72 + (random() - 0.5) * (i % 5 === 0 ? 4 : 1.8);
    const x = Math.round(Math.cos(az) * frequency),
      y = Math.round(Math.sin(az) * frequency);
    const mag = Math.hypot(x, y) || 1;
    waves.push({
      x,
      y,
      phase: random() * Math.PI * 2,
      sx: (x / mag) * (0.056 + 0.052 * random()),
      sy: (y / mag) * (0.056 + 0.052 * random()),
    });
  }
  // Each integer wavevector repeats on the same 256 phases. Cache one
  // period per wave. A quarter turn also gives the co-located elevation,
  // without another texture or millions of trigonometric evaluations.
  for (const w of waves) {
    w.cycle = Float32Array.from({length:n}, (_,i)=>Math.sin(i*2*Math.PI/n+w.phase));
    w.amplitude = Math.hypot(w.sx,w.sy);
  }
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      let sx = 0,
        sy = 0, crest = 0;
      for (const w of waves) {
        const at = (x * w.x + z * w.y) & (n-1);
        const a = w.cycle[at];
        crest += w.amplitude * w.cycle[(at + n/4) & (n-1)];
        sx += w.sx * a;
        sy += w.sy * a;
      }
      const i = (z * n + x) * 4;
      data[i] = Math.round(127.5 + clamp(sx, -1, 1) * 127.5);
      data[i + 1] = Math.round(127.5 + clamp(sy, -1, 1) * 127.5);
      // The blue mip chain carries E[|slope|²]. Filtered RG alone loses
      // the spread of subpixel normals before the nonlinear sun highlight.
      const dx = data[i] / 127.5 - 1, dy = data[i + 1] / 127.5 - 1;
      data[i + 2] = Math.round(127.5 * (dx * dx + dy * dy));
      // A signed crest index, not a bathymetric displacement.
      data[i + 3] = Math.round(127.5 + 127.5 * clamp(crest, -1, 1));
    }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Wave packets propagate at different phase speeds. A rotated lookup
// needs the inverse rotation on its slopes before they can be added in
// world space. B retains unresolved energy when the wind ripples minify.
export const seaBandsGLSL = `
      float waveGroup=noise2((p+waveDrift)*.0034+vec2(-t*.003,t*.002));
      mat2 crossSea=mat2(.8,.6,-.6,.8), ruffle=mat2(.96,-.28,.28,.96);
      vec4 band0=texture2D(waves,(p+waveDrift)*.00091+vec2(-.0025,.0018)*t,waveBias);
      vec2 w0=band0.rg*2.-1.;
      vec4 band1=texture2D(waves,(p+waveDrift)*.0063+vec2(-.008,.004)*t+w0*.035,waveBias);
      vec2 w1=band1.rg*2.-1.;
      vec4 band2=texture2D(waves,crossSea*(p+waveDrift)*.032+vec2(-.021,.012)*t+w1*.025,waveBias);
      vec2 w2=(band2.rg*2.-1.)*crossSea;
      vec4 band3=texture2D(waves,ruffle*(p+waveDrift)*.132+vec2(-.036,.027)*t,waveBias);
      vec2 w3=(band3.rg*2.-1.)*ruffle;
      // Streaks of short wind ripples ride across the longer swells. Carry
      // the varying amplitude into the unresolved slope variance as well.
      vec2 windCoord=mat2(.8,-.6,.6,.8)*(p+waveDrift);
      float breeze=noise2(windCoord*vec2(.008,.051)+vec2(-.021,.016)*t+w0*.31);
      float chop=mix(.69,1.38,breeze);
      float fetch=(.74+.52*waveGroup)*rough;
      vec4 amplitude=vec4(.082,.111,.094*detail*chop,.068*detail*chop)*fetch;
      amplitude*=mix(vec4(1.),vec4(.31,.36,.37,.44),sheltered);
      vec2 slope=w0*amplitude.x+w1*amplitude.y+w2*amplitude.z+w3*amplitude.w;
      vec4 moment=2.*vec4(band0.b,band1.b,band2.b,band3.b);
      vec4 resolved=vec4(dot(w0,w0),dot(w1,w1),dot(w2,w2),dot(w3,w3));
      float componentVariance=.5*dot(max(moment-resolved,vec4(0.)),amplitude*amplitude);
      float elevation=dot(vec3(band0.a,band1.a,band2.a)-.5,vec3(.55,.80,.36));
      vec3 normal=normalize(vec3(slope.x,1.,slope.y));
`;
