// Visible angular radii and apparent directions come from the scene ephemeris.
// The normal at the centre of the Moon faces the observer, along -moonDir.
export const celestialDiscsGLSL = `
  uniform vec2 discRadii;
  uniform vec3 lunarLightDirection;
  uniform float horizonSin;

  vec3 celestialRadiance(vec3 ray) {
    float pixel=max(.00002,max(length(dFdx(ray)),length(dFdy(ray))));
    float limb=smoothstep(horizonSin-.5*pixel,horizonSin+.5*pixel,ray.y);
    float sunDist=length(ray-sunDir), moonDist=length(ray-moonDir);
    if(limb<=0. || (sunDist>discRadii.x+pixel && moonDist>discRadii.y+pixel))return vec3(0.);
    float altitude=max(0.,ray.y);
    float oblique=exp(-altitude/.075);
    float transmission=(1.-.83*mist)*(1.-.78*smoothstep(.55,.98,cloudiness));
    vec3 light=vec3(0.);
    if(sunDist<discRadii.x+pixel){
      float coverage=1.-smoothstep(discRadii.x-.5*pixel,discRadii.x+.5*pixel,sunDist);
      float radius=sunDist/discRadii.x;
      float centre=sqrt(max(0.,1.-radius*radius));
      vec3 color=mix(vec3(6.8,5.8,4.7),vec3(4.9,1.10,.19),oblique);
      light+=color*mix(.72,1.,centre)*coverage;
    }
    if(moonDist<discRadii.y+pixel){
      vec3 right=cross(moonDir,vec3(0.,1.,0.));
      right=dot(right,right)>.000001?normalize(right):vec3(1.,0.,0.);
      vec3 up=cross(right,moonDir);
      vec2 uv=vec2(dot(ray,right),dot(ray,up))/discRadii.y;
      float radius=length(uv);
      float coverage=1.-smoothstep(discRadii.y-.5*pixel,discRadii.y+.5*pixel,moonDist);
      vec3 normal=normalize(vec3(uv,sqrt(max(0.,1.-radius*radius))));
      float incidence=dot(right*normal.x+up*normal.y-moonDir*normal.z,lunarLightDirection);
      float lit=smoothstep(-.035,.075,incidence)*(.56+.44*sqrt(max(0.,incidence)));
      float maria=1.-.16*exp(-8.*dot(uv-vec2(-.2,.18),uv-vec2(-.2,.18)))
                    -.09*exp(-12.*dot(uv-vec2(.27,.24),uv-vec2(.27,.24)));
      vec3 tint=mix(vec3(1.65,1.58,1.48),vec3(1.10,.53,.23),oblique);
      // Daylight fills the unilluminated portion of the apparent disc with skylight.
      light+=coverage*maria*tint*(lit+night*.012*(1.-lit));
    }
    return light*transmission*limb;
  }`;
