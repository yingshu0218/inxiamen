// The same signed field serves the coarse skyline, the streamed districts
// and recovered raw meshes. One texel covers 1.25 metres of roof.
export const roofGLSL=`
uniform sampler2D roofField;
vec3 deckColour(vec3 paint,vec2 coords,float pixel){
  float field=(texture2D(roofField,coords).r*255.-20.)*.2;
  float inset=abs(field);
  float w=clamp(.46*pixel,.055,1.4);
  float detail=1.-smoothstep(.6,2.6,pixel);
  float relief=1.-smoothstep(1.35,4.,pixel);
  float cap=1.-smoothstep(.30-w,.30+w,inset);
  float shade=1.-smoothstep(.39,1.38+w,inset);
  float wing=smoothstep(.0,.85,-field);
  paint*=mix(vec3(1.),vec3(.64,.695,.73),wing*relief);
  paint*=1.-shade*mix(.40,.53,detail)*relief;
  vec3 coping=paint*.94+vec3(.34,.32,.28);
  return mix(paint,coping,cap*detail);
}`;

// A close camera can briefly see the skyline while a tile is in transit.
// Keep the flat-shaded material and its existing draw ranges. At genuine
// skyline distances the vertex colours alone carry the district palette.
export function shadeLoadingHomes(material,texture) {
  material.customProgramCacheKey=()=> 'residential-skyline';
  material.onBeforeCompile=shader=>{
    shader.uniforms.roofField={value:texture};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec2 homeUV;
        varying vec2 homeCoords;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        homeCoords=homeUV;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 homeCoords;
        ${roofGLSL}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(homeCoords.y>0. && dot(vViewPosition,vViewPosition)<6250000.){
          if(homeCoords.x>0.){
            vec2 fw=fwidth(homeCoords*vec2(textureSize(roofField,0)) * 1.25);
            diffuseColor.rgb=deckColour(diffuseColor.rgb,homeCoords,max(fw.x,fw.y));
          }else{
            // Shared corners have no per-edge UVs. Project onto the wall
            // tangent and anchor rows to the wall foot, even on a slope.
            vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 dx=dFdx(world), dy=dFdy(world);
            vec3 n=cross(dx,dy);
            vec2 axis=normalize(vec2(n.z,-n.x));
            vec2 q=vec2(dot(axis,world.xz)/3.32,(homeCoords.y*512.-1.)/3.08);
            // The tangent already uses derivatives. Project the pixel
            // footprint onto it without taking a second derivative.
            vec2 span=vec2((abs(dot(axis,dx.xz))+abs(dot(axis,dy.xz)))/3.32,
              fwidth(homeCoords.y)*512./3.08);
            float detail=1.-smoothstep(.24,.82,max(span.x,span.y));
            vec2 aa=min(.52*span+.012,vec2(.24));
            vec2 edge=abs(fract(q)-vec2(.5,.56));
            vec2 pane=1.-smoothstep(vec2(.31,.28)-aa,vec2(.31,.28)+aa,edge);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.30,.38,.43),pane.x*pane.y*detail);
          }
        }`);
  };
}
