// Shared by the city and the surrounding arrival terrain. Keep all noise in
// metre coordinates across the seam and filter it by the projected pixel.
export const groundMaterials = `
      float geoHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float geoNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(geoHash(i),geoHash(i+vec2(1,0)),f.x),mix(geoHash(i+vec2(0,1)),geoHash(i+vec2(1,1)),f.x),f.y);}
      vec3 shadeGround(vec3 plot, vec2 gXZ, out float grain, out float thicket) {
      float footprint=max(length(dFdx(gXZ)),length(dFdy(gXZ)));
      grain=mix(geoNoise(gXZ*.31),.5,smoothstep(.45,1.6,footprint*.31));
      thicket=mix(geoNoise(gXZ*.084+grain*.55),.5,smoothstep(.45,1.6,footprint*.084));
      // The map contains two coverage channels and a material tone. Do not
      // use the colour of a Sentinel pixel as the surface of a city block.
      float detail=1.-smoothstep(2.,10.,footprint);
      float grit=(geoNoise(gXZ*.91)-.5)*(1.-smoothstep(.5,1.9,footprint));
      float relief=(grain-.5)*.215+(thicket-.5)*.146+grit*.225;
      float border=detail*((thicket-.5)*.19+(grain-.5)*.12);
      float vegetation=mix(plot.r,smoothstep(.36,.64,plot.r+border),detail);
      float bare=mix(plot.b,smoothstep(.36,.64,plot.b+border),detail);
      float tone=plot.g;
      vec3 woods=mix(vec3(.023,.055,.033),vec3(.073,.124,.061),.63*thicket+.37*grain);
      vec3 lawn=mix(vec3(.077,.132,.051),vec3(.143,.208,.083),.58*thicket+.42*grain);
      vec3 leaves=mix(woods,lawn,smoothstep(.17,.79,tone))*(1.+relief*.68);
      vec3 mineral=mix(vec3(.184,.146,.105),vec3(.48,.393,.27),smoothstep(.31,.98,tone));
      // Suppress sub-pixel joints at grazing angles and on the high pass.
      vec2 slab=gXZ*mat2(.197,.052,-.052,.197);
      vec2 joint=abs(fract(slab+.5)-.5);
      float seam=1.-smoothstep(.004,.017+.14*footprint,min(joint.x,joint.y));
      float inset=seam*.11*(1.-smoothstep(.14,.89,footprint));
      vec3 stone=mix(vec3(.098,.107,.105),vec3(.25,.241,.215),smoothstep(.22,.81,tone));
      return mix(mix(stone*(1.-inset),mineral,bare)*(1.+relief),leaves,vegetation);
      }
`;
