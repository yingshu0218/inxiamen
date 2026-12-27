// Shared by terrain and streets. Vertices are in city metres. The high-density
// centre covers the island without spending an extra sampler on terrain.
// Match the pixel boundaries in tools/prepare-island-shade.py.
export const islandShadeGLSL=`
  vec2 islandShadeUV(vec2 xz){
    vec2 low=vec2(-6500.,-9150.), high=vec2(7860.,6650.);
    vec2 pixel=vec2(640.,440.) + (clamp(xz,low,high)-low)*.2;
    pixel+=min(xz-low,vec2(0.))*vec2(640./12500.,440./6850.);
    pixel+=max(xz-high,vec2(0.))*vec2(584./11140.,496./9350.);
    return vec2(pixel.x,4096.-pixel.y)/4096.;
  }
`;
