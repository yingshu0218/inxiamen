import { MathUtils } from 'three';

const {smoothstep}=MathUtils;

// One direct source shared by terrain, buildings and aircraft. The ambient
// hemisphere represents cool skylight from above and a weaker diffuse
// return from the ground. A cloud deck moves energy from the key to the sky.
// Work in scene-linear RGB. Do not re-bake the environment probe per frame.
export function coastalDaylight(scene, sun, hemi, state, altitude, night, moonStrength, flash) {
  const day=1-night;
  const grazing=1-smoothstep(altitude,.045,.44);
  const deck=smoothstep(state.cloud,.45,.94);
  const warm=grazing*day*(1-.72*deck);
  const diffuse=deck*day;
  const strength=smoothstep(altitude,-.019,.055);
  const solar=(1.29+1.88*smoothstep(altitude,-.034,.34))*strength;

  sun.color.setRGB(1.025-.555*night, .956-.389*warm+.074*night, .869-.588*warm+.601*night);
  sun.intensity=solar*(1-.52*deck)*(1-.59*state.rain)+.57*moonStrength;
  hemi.color.setRGB(.647+.206*diffuse+.04*warm-.067*night,
    .838+.084*diffuse-.10*warm-.078*night,1);
  hemi.groundColor.setRGB(.382+.061*warm-.151*night,
    .326-.065*warm-.036*night, .268-.085*warm+.066*night);
  const twilight=day*(.78+.22*smoothstep(altitude,-.10,.17));
  hemi.intensity=(.17+twilight*(.88+.58*deck))*(1-.22*state.rain)+.58*flash;
  scene.environmentIntensity=(.07+twilight*(.37+.15*deck))*(1-.30*state.rain);
}

// Apply a short, directional air path to geometry before tone mapping.
// Preserve the long-range Three.js weather fog. This local term is bounded
// and goes to zero at night, inside the camera and in dense marine fog.
export const aerialGLSL = `
  vec4 coastalAir(vec3 delta,vec3 sun,float haze){
    float metres=length(delta);
    float day=smoothstep(-.095,.10,sun.y);
    float air=day*smoothstep(35.,710.,metres)
      *(1.-smoothstep(.26,.75,haze))*(1.-smoothstep(1700.,5100.,cameraPosition.y));
    float path=(1.-exp(-min(metres,6600.)*.000034))*air;
    float toward=max(0.,dot(sun,delta)/max(.1,metres));
    float warm=1.-smoothstep(.03,.38,sun.y);
    vec3 scatter=mix(vec3(.235,.417,.647),vec3(.344,.299,.369),warm);
    scatter+=mix(vec3(.33,.365,.39),vec3(.94,.40,.12),warm)*pow(toward,7.);
    return vec4(scatter*path,1.-path);
  }
`;
