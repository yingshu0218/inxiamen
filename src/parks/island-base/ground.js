import atlas from './atlas.json' with { type: 'json' };

export const parkGroundAtlas = atlas;

export const parkGroundUniforms = `
uniform vec4 gParkBounds[${atlas.sites.length}];
`;

export const parkGroundFragment = `
for(int parkIndex=0; parkIndex<${atlas.sites.length}; ++parkIndex){
  vec4 bounds=gParkBounds[parkIndex];
  vec2 offset=gXZ-bounds.xy;
  if(all(greaterThan(offset,vec2(0.))) && all(lessThan(offset,bounds.zw))){
    vec2 parkUV=offset/bounds.zw;
    float col=mod(float(parkIndex),${atlas.columns}.);
    float row=floor(float(parkIndex)/${atlas.columns}.);
    vec2 tileCount=vec2(${atlas.columns}.,${atlas.rows}.);
    vec2 uv=(parkUV+vec2(col,row))/tileCount;
    vec2 pixelScale=1./(bounds.zw*tileCount);
    vec2 park=terrainMask(vec2(uv.x,1.-uv.y),maskDx*pixelScale,maskDy*pixelScale,
      gMainlandParkMask,gMainlandParkMaskLimits).rg;
    vec3 planted=mix(vec3(.021,.050,.025),vec3(.079,.122,.055),.75*thicket+.25*grain);
    vec3 path=mix(vec3(.145,.126,.099),vec3(.28,.247,.190),.55*grain+.45*thicket);
    diffuseColor.rgb=mix(diffuseColor.rgb,planted,.73*smoothstep(.12,.83,park.r));
    diffuseColor.rgb=mix(diffuseColor.rgb,path,.81*park.g);
    break;
  }
}
`;
