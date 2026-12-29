// Court packets predate separate garden finishes. Keep their v2 codes on
// disk and upgrade them identically in the source and fast loading paths.
// No other mesh (a flat roof in particular) inherits ground occlusion.
export const garden=104, apron=105;
export function courtFinish(code) {
  return code===0 ? garden : code===22 ? apron : code;
}
export function packetFinish(style) {
  return style===garden ? 0 : style===apron ? 22 : style;
}

export const gardenGLSL=`
  if(gardenSurface && diffuseColor.g>diffuseColor.r && diffuseColor.g>diffuseColor.b){
    // Colour is the linear finish of a planted bed. The other surfaces
    // sharing the old zero code are the grey and cream stone edging.
    vec2 p=scenePos.xz;
    float rangeToBed=distance(scenePos,cameraPosition);
    float span=max(length(dFdx(p)),length(dFdy(p)));
    float detail=1.-smoothstep(.19,1.16,span);
    float fine=1.-smoothstep(.045,.33,span);
    vec2 axis=p*mat2(.93,.37,-.37,.93);
    float clumps=shash(floor(p*1.4))-.5;
    float blades=shash(floor(axis*vec2(5.,9.)))-.5;
    float rows=sin(.97*axis.x+.22*sin(axis.y*.39));
    float stain=sin(.43*axis.y+.86*sin(.52*p.x))*sin(.57*axis.x);
    vec3 leaves=diffuseColor.rgb*vec3(.64,.78,.76);
    leaves*=1.+.083*stain+.062*rows+.195*detail*clumps+.29*fine*blades;
    leaves+=vec3(.008,.012,.002)*max(0.,stain);
    diffuseColor.rgb=mix(diffuseColor.rgb,leaves,1.-smoothstep(650.,1400.,rangeToBed));
  }
  if(courtApron){
    vec2 p=scenePos.xz;
    float detail=1.-smoothstep(.3,1.7,length(fwidth(p)));
    float grain=shash(floor(p*2.))-.5;
    float tone=shash(floor(p/4.4))-.5;
    diffuseColor.rgb*=.87+detail*(.11*tone+.092*grain);
  }
`;
