// The same angular transform feeds the sky, water and glazing. Static
// building materials can import it without loading the volume integrator.
export const directionalWarp = `
  uniform mat3 cloudFrame;
  uniform vec3 cloudFocus;
  uniform float focusWarp;
  vec3 warpAround(vec3 d,vec3 axis,float b){
    float c=dot(d,axis);
    return ((d-axis*c)*sqrt(1.-b*b)+axis*(c-b))/(1.-b*c);
  }
  vec3 warpDirection(vec3 d,float b){return warpAround(d,cloudFocus,b);}
  // Each capture has its own camera basis. Its poles stay outside the
  // central view, even when the viewer looks vertically or rolls.
  vec2 directionUV(vec3 world,mat3 frame){
    vec3 d=world*frame;
    float az=dot(d.xz,d.xz)>1.e-12?atan(d.x,-d.z):0.;
    return vec2(az*.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);
  }`;
export const cloudViewGLSL =
  directionalWarp +
  `
  uniform sampler2D cloudLight, cloudDepth;
  uniform vec3 cloudEye;
  uniform vec4 stormStrike;
  vec3 stormGlow(vec3 origin,vec3 ray){
    if(stormStrike.w<=0.) return vec3(0.);
    vec3 toStrike=stormStrike.xyz-origin;
    float facing=max(0.,dot(ray,toStrike/max(1.,length(toStrike))));
    return vec3(.55,.65,.90)*stormStrike.w*pow(facing,14.);
  }
  vec2 airUV(vec3 ray){
    return directionUV(warpDirection(ray,focusWarp),cloudFrame);
  }
  vec3 airBeamColor(vec3 sun){
    return mix(vec3(1.20,.47,.14),vec3(1.02,.89,.68),smoothstep(.02,.49,sun.y));
  }`;
