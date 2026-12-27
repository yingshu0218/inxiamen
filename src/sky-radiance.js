import * as THREE from 'three';

// Clear air seen between the banks, shared by the camera, water and glass.
// Only the angle to the sun and elevation enter the scattering terms. In
// particular no longitude, pole or texture seam is defined at the zenith.
export const clearAirGLSL = `
vec3 clearAir(vec3 ray, vec3 sun, float cover, float haze, float dusk, float night, vec3 fogTint){
  float up=max(0.,ray.y), forward=max(0.,dot(ray,sun));
  float aloft=smoothstep(350.,4700.,cameraPosition.y);
  float horizon=exp(-up*mix(5.,8.,aloft));
  float warm=1.-smoothstep(.025,.39,sun.y);
  float glow=pow(forward,5.);
  vec3 blue=mix(vec3(.036,.172,.478),vec3(.019,.094,.305),aloft);
  vec3 zenith=mix(blue,vec3(.078,.14,.32),warm);
  vec3 rim=mix(vec3(.58,.77,.94),vec3(.75,.47,.38),warm*(.46+.54*forward));
  vec3 day=mix(zenith,rim,horizon);
  day+=vec3(.12,.14,.15)*pow(forward,3.)*(1.-.55*warm);
  day=mix(day,mix(vec3(.043,.077,.19),vec3(.32,.27,.36),horizon),dusk);
  day+=vec3(.88,.255,.055)*warm*glow*exp(-up*4.)*(1.-.72*dusk);
  float gray=smoothstep(.46,.96,cover)*(1.-aloft);
  day=mix(day,mix(vec3(.21,.29,.39),fogTint,horizon),.79*gray);
  float halo=smoothstep(-.021,.015,sun.y)*(1.-.76*haze)*(1.-.74*gray);
  vec3 sunlight=mix(vec3(1.18,.33,.073),vec3(1.36,1.12,.76),smoothstep(-.005,.28,sun.y));
  day+=sunlight*.64*exp(-length(ray-sun)*16.)*halo;
  vec3 dark=mix(vec3(.003,.009,.028),vec3(.027,.043,.084),horizon);
  return mix(mix(day,dark,night),fogTint,haze*(.20+.68*horizon));
}`;

// The PBR lighting probe is diffuse fill only. Keep clouds and the sun out
// of it so even polished materials cannot reveal a second, fixed sky.
export function skyFillTexture() {
  const width = 256, height = width / 2;
  const pixels = new Uint8Array(width * height * 4);
  const ground = new THREE.Color(.12, .135, .145);
  const horizon = new THREE.Color(.56, .62, .68);
  const zenith = new THREE.Color(.17, .31, .54);
  for (let y = 0; y < height; y++) {
    const elevation = Math.sin(Math.PI * ((y + .5) / height - .5));
    const color = horizon.clone().lerp(elevation > 0 ? zenith : ground, 1 - Math.exp(-4 * Math.abs(elevation)));
    const row = [color.r * 255, color.g * 255, color.b * 255, 255];
    for (let x = 0; x < width; x++) pixels.set(row, 4 * (y * width + x));
  }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
