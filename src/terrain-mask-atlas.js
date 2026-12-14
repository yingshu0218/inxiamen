import atlas from './terrain-mask-atlas.json' with { type: 'json' };

const [width, height] = atlas.size;
const vec4 = values => `vec4(${values.map(v => v.toFixed(9)).join(',')})`;

const nameByRegion = {
  huandao: 'gHuandaoMask',
  mainlandParks: 'gMainlandParkMask',
  gulangyu: 'gGulangyuMask',
};

const regions = Object.entries(atlas.regions).map(([key, { sourceSize, crop, origin }]) => {
  const name = nameByRegion[key];
  const [sourceWidth, sourceHeight] = sourceSize;
  const [left, top, right, bottom] = crop;
  const [x, y] = origin;
  // TextureLoader uploads with flipY. Callers keep their original bottom-up UVs.
  const transform = vec4([sourceWidth / width, sourceHeight / height, (x - left) / width,
    1 - (y + sourceHeight - top) / height]);
  const limits = vec4([(x + .5) / width, 1 - (y + bottom - top - .5) / height,
    (x + right - left - .5) / width, 1 - (y + .5) / height]);
  return `const vec4 ${name}=${transform};\nconst vec4 ${name}Limits=${limits};`;
}).join('\n');

export const terrainMaskUniforms = `
uniform sampler2D gTerrainMasks;
${regions}
vec3 terrainMask(vec2 uv, vec2 dx, vec2 dy, vec4 transform, vec4 limits) {
  vec2 p=clamp(uv*transform.xy+transform.zw,limits.xy,limits.zw);
  dx*=transform.xy;
  dy*=transform.xy;
  vec2 atlasSize=vec2(${width}.,${height}.);
  float footprint=max(length(dx*atlasSize),length(dy*atlasSize));
  // Keep the farthest mip footprint within the repeated edge texels.
  float gradientLimit=min(1.,24./max(1.,footprint));
  return textureGrad(gTerrainMasks,p,dx*gradientLimit,dy*gradientLimit).rgb;
}
`;
