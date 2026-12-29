// The two rows of a 4 x 4 metre square occupy R and G. Each byte stores
// two survey indices. Never filter bytes or interpolate orientation labels.
export const parcelGLSL = `
  uniform sampler2D gParcels;
  float parcelAt(ivec2 p){
    ivec2 at=clamp(p,ivec2(0),textureSize(gParcels,0)*2-1);
    vec2 packedRows=texelFetch(gParcels,at/2,0).rg;
    float pair=floor(255.*((at.y&1)==0 ? packedRows.x : packedRows.y)+.5);
    return (at.x&1)==0 ? floor(pair*.0625) : mod(pair,16.);
  }
  float parcelFraction(vec4 v,vec2 t){
    return mix(mix(v.x,v.y,t.x),mix(v.z,v.w,t.x),t.y);
  }
  // Local survey polygons keep their own colours and edges. Use the
  // field for paving direction only. This avoids painting a concrete grid
  // across a playing field, a green tarpaulin or an excavated foundation.
  vec3 lotFinish(vec3 color,vec2 p,float span,float grain,float thicket){
    float hard=1.-smoothstep(.016,.059,max(color.r,color.b)-min(color.r,color.b));
    float earth=smoothstep(.042,.112,color.r-color.g);
    float detail=1.-smoothstep(.44,2.6,span);
    float speckle=(geoNoise(p*.88)-.5)*(1.-smoothstep(.34,1.45,span));
    float tone=(grain-.5)*.19+(thicket-.5)*.115+speckle*.30;
    if(detail>0.){
      float index=parcelAt(ivec2(floor((p+vec2(6144.,9216.))*.5)));
      if(any(notEqual(textureSize(gParcels,0),ivec2(3456,3968))))index=0.;
      float a=(index>=4. && index<=11.?index-4.:2.)*.19634954;
      vec2 axis=vec2(cos(a),sin(a));
      vec2 q=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)));
      vec2 bay=q/vec2(5.4,4.);
      vec2 line=abs(fract(bay+.5)-.5);
      float aa=.013+.18*span;
      float edge=(1.-smoothstep(0.,aa,min(line.x,line.y)))*min(1.,.042/aa);
      float face=geoHash(floor(bay))-.5;
      float dirt=geoNoise(q*vec2(.07,.76)+grain)-.5;
      tone+=detail*(hard*(.18*face-.29*edge)+.26*earth*dirt);
    }
    return color*(1.+tone);
  }
  vec3 parcelGround(vec3 coarse,vec2 p,vec2 context,float span,
                    float grain,float thicket,float park){
    // A WebGL2 device limited to 2048 may have resized the image. Packed
    // cells cannot be resampled. Keep the underlying paving in that case.
    if(any(notEqual(textureSize(gParcels,0),ivec2(3456,3968))))return coarse;
    vec2 q=(p+vec2(6144.,9216.))*.5-.5;
    ivec2 o=ivec2(floor(q));
    vec2 f=fract(q);
    vec4 code=vec4(parcelAt(o),parcelAt(o+ivec2(1,0)),
                   parcelAt(o+ivec2(0,1)),parcelAt(o+ivec2(1,1)));
    vec4 land=step(1.,code);
    float weight=parcelFraction(land,f)*(1.-smoothstep(1.7,4.6,span));
    float grass=parcelFraction(step(11.5,code),f);
    float soil=parcelFraction(land-step(3.5,code),f);
    float filterM=.062+.30*min(1.45,span);
    float edge=(grain-.5)*.13+(thicket-.5)*.061;
    float turf=smoothstep(.5-filterM,.5+filterM,grass+edge);
    float earth=smoothstep(.5-filterM,.5+filterM,soil+edge*.73);
    // Preserve survey boundaries for municipal greens and street trees.
    turf=max(turf,.86*smoothstep(.34,.83,park));
    float id=parcelFraction(code,step(vec2(.5),f));
    float angle=((id>=4. && id<=11.)?id-4.:1.)*.19634954;
    vec2 axis=vec2(cos(angle),sin(angle));
    vec2 local=vec2(dot(axis,p),dot(vec2(-axis.y,axis.x),p));
    // Hard courts and delivery aprons follow the nearest wall. Keep
    // scale variation in the concrete finish when fine joints disappear.
    vec2 bay=local/vec2(5.2,3.9);
    vec2 lines=abs(fract(bay+.5)-.5);
    float spread=.011+.18*span;
    float joint=1.-smoothstep(.0,spread,min(lines.x,lines.y));
    float fine=1.-smoothstep(.48,2.9,span);
    float apron=smoothstep(.54,.96,context.y);
    float grit=(geoNoise(p*1.63)-.5)*(1.-smoothstep(.26,.86,span));
    float age=geoHash(floor(bay))-.5;
    float pad=(geoHash(floor(bay/vec2(4.,3.)))-.5)*(1.-smoothstep(2.,5.,span));
    float slabVariation=(age*.135-.32*joint*min(1.,.041/spread))*fine;
    float verge=1.-smoothstep(filterM,filterM+.125,abs(grass-.5));
    float sand=(geoNoise(p*.066+grain*.26)-.5);
    float tones=.45*grain+.55*thicket;
    vec3 court=mix(vec3(.139,.146,.145),vec3(.228,.214,.184),.19+.48*tones+.31*pad);
    court*=1.+slabVariation+.17*pad+.125*apron-.085*verge+.14*grit;
    // The survey gives only the material. Fine gravel, striations and
    // variation in planting are modelled in metres and filtered in screen space.
    float dry=parcelFraction(clamp((code-1.)*.5,0.,1.),f);
    float furrows=geoNoise(local*vec2(.076,.62))-.5;
    vec3 earthTint=mix(vec3(.205,.149,.102),vec3(.371,.295,.206),
                       clamp(.24+.40*dry+.30*tones+.39*sand,0.,1.));
    earthTint*=1.+.17*grit+.21*furrows*fine;
    float density=parcelFraction(clamp((code-11.)*.25,0.,1.),f);
    vec3 greens=mix(vec3(.113,.166,.065),vec3(.044,.094,.044),
                    clamp(.8*density-.54*sand+.35*(grain-.5),0.,1.));
    vec3 result=mix(mix(court,earthTint,earth),greens,turf);
    result*=1.+(.19+.18*turf)*(tones-.5);
    return mix(coarse,result,.94*weight);
  }
`;
