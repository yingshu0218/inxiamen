// Stadium, dock and campus axes follow mapped pitches and the visible
// track edges. Field markings are schematic, in scene metres.
export const bayTracks = `
  vec2 mainStadium=gXZ-vec2(-9968.9,662.);
  vec2 dockField=gXZ-vec2(-8557.5,3569.);
  bool stadium=abs(mainStadium.x)<76. && abs(mainStadium.y)<108.;
  bool dock=abs(dockField.x)<60. && abs(dockField.y)<99.;
  vec2 westCampus=gXZ-vec2(-10439.,-2175.);
  vec2 eastCampus=gXZ-vec2(-7808.,-1852.);
  bool westTrack=max(abs(westCampus.x),abs(westCampus.y))<86.;
  bool eastTrack=abs(eastCampus.x)<52. && abs(eastCampus.y)<90.;
  if(stadium||dock||westTrack||eastTrack){
    vec2 p=abs(stadium ? mat2(.996,.089,-.089,.996)*mainStadium :
               dock ? dockField : eastTrack ? eastCampus :
               mat2(.771,.636,-.636,.771)*westCampus);
    float radius=stadium ? 52. : dock ? 47. : 45.;
    float arc=length(vec2(p.x,max(0.,p.y-(stadium ? 37.:39.))));
    float aa=clamp(footprint*.6,.085,5.);
    float margin=(westTrack||eastTrack) ? min(aa,1.) : aa;
    float mask=1.-smoothstep(radius-margin,radius+margin,arc);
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
  // Two rows of practice courts along the west edge of the eastern campus.
  vec2 courts=gXZ-vec2(-7875.,-1866.);
  if(abs(courts.x)<18. && abs(courts.y)<42.){
    vec2 p=abs(mod(courts+vec2(18.,42.),vec2(18.,28.))-vec2(9.,14.));
    float line=max(p.x-7.,p.y-12.5);
    float aa=clamp(footprint*.6,.085,3.);
    vec3 base=mix(vec3(.29,.103,.078),vec3(.066,.154,.172),
                  1.-smoothstep(-aa,aa,line));
    float keyLine=abs(max(p.x-2.4,7.7-p.y));
    float stripe=min(min(abs(line),keyLine),min(p.y,abs(length(p)-1.8)));
    float chalk=(1.-smoothstep(.03,.09+aa,stripe))*(1.-step(.1,line));
    diffuseColor.rgb=mix(base*(.91+.18*grain),vec3(.76,.72,.62),chalk*min(1.,.14/aa));
  }
`;
