import * as THREE from 'three';

// Clear air seen between the banks, shared by the camera, water and glass.
// Only the angle to the sun and elevation enter the scattering terms. In
// particular no longitude, pole or texture seam is defined at the zenith.
export const clearAirGLSL = `
vec3 clearAir(vec3 ray, vec3 sun, float cover, float haze, float dusk, float night, vec3 fogTint){
  float up=max(0.,ray.y), forward=max(0.,dot(ray,sun));
  float aloft=smoothstep(350.,4700.,cameraPosition.y);
  // A short marine boundary layer below the clearer blue sky. At low
  // elevations aerosols scatter warm light towards the sun, while the
  // antisolar horizon still receives short wavelengths from above.
  float horizon=exp(-up*mix(8.4,11.5,aloft));
  float warm=1.-smoothstep(.018,.38,sun.y);
  float glow=pow(forward,5.);
  float gray=smoothstep(.46,.96,cover)*(1.-aloft);
  vec3 blue=mix(vec3(.019,.119,.375),vec3(.011,.061,.227),aloft);
  vec3 zenith=mix(blue,vec3(.043,.103,.235),warm);
  vec3 marine=mix(vec3(.115,.389,.681),vec3(.181,.206,.323),warm);
  vec3 rim=mix(vec3(.53,.752,.90),vec3(.537,.345,.264),warm);
  vec3 day=mix(zenith,marine,exp(-up*3.2)*(1.-.64*aloft));
  day=mix(day,rim,horizon);
  day+=vec3(.16,.175,.18)*pow(forward,3.)*(1.-.66*warm);
  day=mix(day,mix(vec3(.021,.058,.151),vec3(.294,.204,.272),horizon),dusk);
  // Extend the last sunlit band to the horizon without painting a full
  // orange ring around the camera or a line through the solar disc.
  float band=exp(-abs(up-.038)*8.);
  day+=warm*(1.-.82*dusk)*band*(vec3(.293,.064,.006)+vec3(1.07,.353,.012)*glow);
  day=mix(day,mix(vec3(.17,.24,.36),fogTint,horizon),.84*gray);
  float halo=smoothstep(-.028,.017,sun.y)*(1.-.85*haze)*(1.-.88*gray);
  vec3 sunlight=mix(vec3(1.55,.47,.064),vec3(1.42,1.19,.885),smoothstep(.022,.36,sun.y));
  float offset=length(ray-sun);
  day+=sunlight*(.65*exp(-offset*12.)+1.06*exp(-offset*48.))*halo;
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
