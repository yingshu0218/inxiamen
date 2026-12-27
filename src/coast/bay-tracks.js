// Axes traced from OpenStreetMap tracks and pitches at Haicang Sports
// Center and the south dock. Field markings are schematic, in scene metres.
export const bayTracks = `
  vec2 mainStadium=gXZ-vec2(-9968.9,662.);
  vec2 dockField=gXZ-vec2(-8557.5,3569.);
  bool stadium=abs(mainStadium.x)<76. && abs(mainStadium.y)<108.;
  bool dock=abs(dockField.x)<60. && abs(dockField.y)<99.;
  if(stadium||dock){
    vec2 p=abs(stadium ? mat2(.996,.089,-.089,.996)*mainStadium : dockField);
    float radius=stadium ? 52.:47.;
    float arc=length(vec2(p.x,max(0.,p.y-(stadium ? 37.:39.))));
    float aa=clamp(footprint*.6,.085,5.);
    float mask=1.-smoothstep(radius-aa,radius+aa,arc);
    float lane=abs(fract((radius-arc)/1.22+.5)-.5)*1.22;
    float lines=(1.-smoothstep(.02,.06+aa,lane))*smoothstep(radius-10.2,radius-9.6,arc);
    vec3 rubber=vec3(.35,.095,.052)*(.93+.15*grain);
    vec2 halfField=vec2(34.,52.5);
    float edge=max(p.x-halfField.x,p.y-halfField.y);
    float pitch=1.-smoothstep(1.8-aa,1.8+aa,edge);
    vec3 turf=vec3(.061,.167,.053)*(.91+.14*grain+.06*step(.5,fract(p.y/13.125)));
    float penalty=abs(max(p.x-20.16,36.-p.y));
    float goal=abs(max(p.x-9.16,47.-p.y));
    float mark=min(min(p.y,abs(length(p)-9.15)),min(abs(edge),min(penalty,goal)));
    float paint=max(lines,(1.-smoothstep(.06,.15+aa,mark))*pitch);
    vec3 finish=mix(rubber,turf,pitch);
    finish=mix(finish,vec3(.74,.735,.66),paint*.86*min(1.,.17/aa));
    diffuseColor.rgb=mix(diffuseColor.rgb,finish,mask);
  }
`;
