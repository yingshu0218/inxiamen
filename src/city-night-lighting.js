// Dusk thresholds and gains are visual estimates in scene-linear space.
export const fixtures = {
  boulevard: { color:'#ffecd3', radius:1.35, start:.08, end:.76, gain:.83 },
  promenade: { color:'#ffd39d', radius:.76, start:.20, end:.90, gain:.57 },
  led: { color:'#fff4e5', radius:1.46, start:.05, end:.69, gain:.94 },
  bridgeRail: { color:'#f0f2ec', radius:.83, start:.12, end:.81, gain:.71 },
  platform: { color:'#ffdcb1', radius:.81, start:.22, end:.91, gain:.59 },
};

// Keep a preset jump from switching every lit city surface in the same frame.
export function approachCityDarkness(previous, target, dt) {
  return previous + (target-previous) * -Math.expm1(-3*Math.min(Math.max(0,dt),.1));
}

export function addFixture(lamps, point, profile) {
  lamps.add(...point, profile.color, profile.radius, profile);
}

// Fade office suites after the working evening. Residents have a later
// settling time. Both curves meet across midnight and stay fixed per room.
export const windowScheduleGLSL = `
  if (curtain || residentialFacade) {
    float evening = curtain ? 1130. : 1320.;
    float late = smoothstep(evening, evening+120., sceneryMinute)
               + 1.-smoothstep(295.,405.,sceneryMinute);
    float keep = curtain ? .23 : .46;
    lamp *= mix(1., mix(keep,1.,mix(.15,smoothstep(.69,.91,suite),d)), clamp(late,0.,1.));
    // Stable, suite-sized colour groups and a soft ceiling inside each
    // illuminated pane. Integrate to the average when a pane is subpixel.
    float shade = smoothstep(.24,.81,suite*.65+block*.35);
    float header = smoothstep(.31,.82,f.y);
    float blinds = 1.-(.16+.31*shade)*(1.-smoothstep(.27,.58,f.y));
    if (curtain) {
      vec3 offices = mix(vec3(1.25,.87,.51),vec3(.67,.99,1.23),shade);
      lampTint = mix(lampTint,offices,.71);
      lamp *= mix(.86,.59+.54*header,d);
      // A shallow blue spill between storeys keeps the unlit silhouette.
      accent += vec3(.009,.017,.031)*glass*sceneryDarkness*(.39+.61*streetClimate.y);
    } else {
      lampTint = mix(lampTint,vec3(1.43,.91,.56),.29+.26*shade);
      lamp *= mix(.90,blinds*(.79+.29*header),d);
    }
    float bounce = scGauss(surfaceUV.y/8.7)*(.46+.54*block);
    accent += vec3(.044,.030,.021)*bounce*(.48+.52*streetClimate.z)*sceneryDarkness;
  }`;

// Game lighting curves, not shop opening times. All rates wrap at midnight.
// x storefront activity, y architectural lighting, z walkways, w wet asphalt.
function ramp(t,lo,hi){
  const u=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));
  return u*u*(3-2*u);
}
export function updateStreetClimate(out,minute,rain,dt,initial=false){
  const m=((minute%1440)+1440)%1440;
  const shops=ramp(m,350,490)*(1-ramp(m,1250,1430));
  const facade=.28+.72*ramp(m,320,405)*(1-ramp(m,1300,1435));
  const walks=.78+.22*ramp(m,275,350)*(1-ramp(m,1340,1435));
  const gain=initial?1:-Math.expm1(-2.2*dt);
  out.x+=(shops-out.x)*gain;
  out.y+=(facade-out.y)*gain;
  out.z+=(walks-out.z)*gain;
  const water=Math.max(0,Math.min(1,rain*1.35));
  out.w+=(water-out.w)*(initial?1:-Math.expm1(-dt*(water>out.w?.43:.026)));
}
