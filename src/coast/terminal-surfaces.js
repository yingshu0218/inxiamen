// MeshBatch surface IDs. UV units are metres on the quay, ISO container
// widths / lengths and tiers on cargo. Share an exterior across adjoining
// boxes, and filter away small ribs, bars and locks before they alias.
// Quay and cargo are built at runtime. Keep the baked 101/102 codes
// reserved for the waterfront rim and neighbourhood lanes.
export const quaySlab=120, cargoSide=121, cargoDoor=122, cargoTop=123, cargoShed=124, quayLight=125, obstructionLight=126;
export const terminalGLSL=`
  if(abs(kind-${quaySlab}.)<.25) {
    vec2 p=surfaceUV;
    vec2 panel=p/vec2(12.,6.);
    float joint=max(lightLine(panel.x,.0035),lightLine(panel.y,.006));
    float rail=min(abs(p.y-4.),abs(p.y-28.)), fw=max(.03,fwidth(p.y));
    float bed=1.-smoothstep(.69-fw,.69+fw,rail);
    float track=1.-smoothstep(.14-fw,.14+fw,rail);
    float edge=min(abs(p.y+.76),abs(p.y-31.2));
    float hazard=(1.-smoothstep(.7-fw,.7+fw,edge))
      *lightLine((p.x-.85*p.y)/2.6,.24);
    float lines=min(abs(rail-1.65),abs(p.y-1.));
    float paint=1.-smoothstep(.115-fw,.115+fw,lines);
    float dash=(1.-smoothstep(.17-fw,.17+fw,min(abs(p.y-16.),abs(p.y-35.8))))*lightLine(p.x/8.,.24);
    float rubber=lightLine((p.y-13.)/6.,.17)*normBand(8.,25.,p.y,1.);
    diffuseColor.rgb*=1.+.105*(shash(floor(panel))-.5)-.31*joint-.11*rubber-.43*bed;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.13,.135),track);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.59,.12),.86*max(paint,hazard));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.79,.67),.81*dash);
    // Vertex lighting uses the surveyed deck coordinates and real lamp
    // layout. Markings and rails receive the same falloff as the concrete.
    float night=smoothstep(.15,.85,sceneryDarkness);
    float light=seed/255.;
    accent=diffuseColor.rgb*vec3(.52,.385,.224)*night*(.085+light*light);
    wetPaving=streetClimate.w;
  }
  if(abs(kind-${quayLight}.)<.25 || abs(kind-${obstructionLight}.)<.25) {
    accent=(abs(kind-${obstructionLight}.)<.25?vec3(3.,.06,.015):vec3(2.3,1.84,1.19))*smoothstep(.15,.84,sceneryDarkness);
  }
  if(kind>${cargoSide-.5} && kind<${cargoTop+.5}) {
    vec2 q=surfaceUV, f=fract(q), w=fwidth(q);
    bool door=abs(kind-${cargoDoor}.)<.25, cover=abs(kind-${cargoTop}.)<.25;
    float detail=1.-smoothstep(.15,.66,max(w.x,w.y));
    float width=door?.026:.007;
    float seams=max(lightLine(q.x,width),lightLine(q.y,.029));
    float patina=shash(floor(q)+seed);
    float ribs=lightLine(q.x*(door?6.:36.),.205);
    diffuseColor.rgb*=1.10-.22*ribs-.52*seams+.30*(patina-.5)*detail;
    if(door) {
      diffuseColor.rgb*=1.-.40*lightLine(q.x*2.,.043);
      float rods=lightLine((q.x-.126)*4.,.075);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.55,.47),rods*detail*.76);
    } else if(!cover) {
      float badge=normBand(.08,.30,f.x,max(.01,w.x))*normBand(.58,.79,f.y,max(.01,w.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.84,.74),detail*badge*.86);
    }
    float spill=.7+.22*sin(scenePos.x*.045)*cos(scenePos.z*.039);
    accent=diffuseColor.rgb*vec3(.126,.106,.077)*spill*(cover?1.:.64)*smoothstep(.19,.84,sceneryDarkness);
  }
  if(abs(kind-${cargoShed}.)<.25){
    vec2 p=surfaceUV;
    float truss=lightLine(p.x/9.,.023);
    float panes=normBand(6.5,8.8,p.y,.14)*(1.-lightLine(p.x/1.8,.034));
    float bay=lightLine((p.x-4.5)/9.,.27)*normBand(.1,5.2,p.y,.13);
    diffuseColor.rgb*=1.-.16*lightLine(p.x/.38,.24)-.22*truss;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.14,.16),.82*max(bay,panes));
    diffuseColor.rgb+=.065*bay*lightLine(p.y/.58,.18);
    glass=panes*.6;
    lamp=panes*.4;
  }
`;
