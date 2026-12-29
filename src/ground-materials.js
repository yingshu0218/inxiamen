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

      // G encodes fractional cover between earth (36), hardscape (96)
      // and vegetation (252). B decays over 24 metres from walls and roads.
      vec3 islandPaving(vec3 base, vec3 plot, vec2 context, vec2 p, float span,
                        float grain, float thicket, float park, float weight){
        float nearGround=1.-smoothstep(.76,4.2,span);
        float fine=(geoNoise(p*1.41)-.5)*(1.-smoothstep(.24,1.1,span));
        float scatter=(grain-.5)*.24+(thicket-.5)*.20+fine*.26;
        float apron=smoothstep(.67,.95,context.y);
        // Preserve the irregular fringe at the edge of grass or sand
        // without blending two paving types across an entire 5 m cell.
        float tone=context.x+scatter*.38*nearGround;
        float margin=mix(.205,.061,nearGround);
        float turf=smoothstep(.565-margin,.565+margin,tone);
        float soil=1.-smoothstep(.242-.51*margin,.242+.51*margin,tone);
        // Keep mapped woodland and beaches. Soften isolated inferred
        // soil patches; verified site and park masks are applied later.
        turf=max(turf,smoothstep(.29,.83,park)*.91);
        turf=max(turf,.40*plot.r*(1.-apron));
        soil=max(soil,plot.b*smoothstep(.59,.91,plot.g)*.79);
        vec3 planting=mix(vec3(.038,.078,.032),vec3(.112,.177,.067),
          clamp(.45*grain+.55*thicket+.28*(plot.g-.5),0.,1.));
        vec3 earth=mix(vec3(.225,.179,.126),vec3(.388,.328,.232),
          clamp(.47*grain+.34*thicket+.52*(plot.g-.5),0.,1.));
        vec3 stone=mix(vec3(.132,.14,.137),vec3(.196,.19,.169),
          clamp(.12+.46*plot.g+.30*thicket+.29*grain,0.,1.));
        // Fine aggregate and staggered stone courses fade before the
        // joints become subpixel. Never delineate fictitious traffic ways.
        vec2 tile=p*mat2(.96,.28,-.28,.96)/vec2(1.46,.78);
        tile.x+=.5*mod(floor(tile.y),2.);
        vec2 joint=abs(fract(tile)-.5);
        float seam=smoothstep(.465,.494,max(joint.x,joint.y));
        float finish=(geoHash(floor(tile))-.5)*.14-.21*seam;
        stone*=1.+apron*(.116+finish*(1.-smoothstep(.06,.48,span)));
        // Large expansion joints on open hardstanding. Attenuate in the
        // distance and cross-fade into the finer paving around buildings.
        vec2 slabs=p*mat2(.96,.28,-.28,.96)/5.7;
        vec2 edges=abs(fract(slabs+.5)-.5);
        float cut=1.-smoothstep(.001,.012+.11*span,min(edges.x,edges.y));
        stone*=(1.+((geoHash(floor(slabs))-.5)*.084-.135*cut)*
                (1.-apron)*(1.-smoothstep(.22,1.20,span)));
        vec3 ground=mix(mix(stone,earth,soil),planting,turf);
        ground*=1.+scatter*(.74+.45*turf);
        return mix(base,ground,weight*.91);
      }
`;
