import {clearAirGLSL} from './sky-radiance.js';
import {cloudViewGLSL} from './cloud-view.js';

// Share the view's current volumetric cloud capture. Ordinary glazing has
// no fixed panorama. The local skyline is reconstructed from roof heights
// along the reflected ray, even for buildings outside the camera frustum.
export const cityReflectionGLSL = clearAirGLSL + cloudViewGLSL + `
  uniform vec3 facadeHaze;
  uniform float facadeCover, facadeMist, facadeDusk, facadeNight, rippleSeconds;

  vec3 cityRadiance(vec3 p,vec3 ray,float detail){
    float night=facadeNight;
    float day=1.-night;
    float forward=max(0.,dot(ray,citySun));
    vec3 air=clearAir(ray,citySun,facadeCover,facadeMist,facadeDusk,night,facadeHaze);
    vec4 vapor=textureLod(cloudLight,airUV(ray),1.25);
    air=air*(1.-vapor.a)+3.*vapor.rgb;
    air+=stormGlow(p,ray);
    float glint=pow(forward,168.)*(1.-vapor.a)*smoothstep(-.01,.12,citySun.y);
    air+=vec3(1.2,.73,.42)*glint;
    float rim=smoothstep(-.39,.035,ray.y);
    vec3 below=mix(vec3(.014,.024,.036),vec3(.106,.144,.144),day);
    vec3 incoming=mix(below,air,rim);
    if(detail>.01 && ray.y>-.92){
      float cover=0.;
      for(int j=0;j<12;j++){
        float k=float(j);
        float t=10.+k*(7.+1.36*k);
        vec3 samplePoint=p+t*ray;
        float top=roofElevation(samplePoint.xz);
        float spread=2.2+.032*t;
        // Empty cells must stay clear even for a steep ray below the horizon.
        float silhouette=smoothstep(-spread,spread,top-samplePoint.y)
                          *smoothstep(1.,7.,top)*smoothstep(-3.,5.,samplePoint.y);
        cover=max(cover,silhouette*(1.-smoothstep(77.,266.,t)));
        if(cover>.98 || samplePoint.y<-.5)break;
      }
      vec3 mass=mix(vec3(.012,.017,.029),vec3(.075,.116,.155),day)
                +air*vec3(.12,.13,.13);
      incoming=mix(incoming,mass,cover*detail*(1.-.72*facadeMist));
    }
    return incoming;
  }
`;

// Pane mullions, shadow boxes and different blind heights live in each
// existing bay's metre UVs. Filter the small details before the bays merge.
export const glazeCityWindows = `
  if(curtain || residentialFacade){
    vec3 n=normalize(sceneNormal);
    vec3 eye=normalize(cameraPosition-scenePos);
    n*=dot(n,eye)<0.?-1.:1.;
    vec3 acrossPane=vec3(n.z,0.,-n.x);
    float distanceToPane=distance(cameraPosition,scenePos);
    float close=1.-smoothstep(380.,1280.,distanceToPane);
    float resolve=1.-smoothstep(.055,.44,max(fw.x,fw.y));
    float room=shash(vec2(floor(q.x*.333),cell.y)+seed*31.);
    float bow=(occupied-.5)*.011*resolve;
    vec3 facing=normalize(n+acrossPane*bow+vec3(0.,(.012*(f.y-.5)+bow)*resolve,0.));
    vec3 ray=reflect(-eye,facing);
    float grazing=pow(1.-clamp(dot(eye,n),0.,1.),3.);
    vec3 sky=mix(vec3(.018,.033,.066),vec3(.24,.40,.59),1.-facadeNight);
    if(close>.01 && (curtain || resolve>.01)){
      vec3 reflected=cityRadiance(scenePos+3.6*n,ray,curtain?close:.25*close);
      sky=mix(sky,reflected,curtain?close:close*resolve);
    }
    float low=smoothstep(.4,18.,surfaceUV.y);
    float transom=normBand(.075,.245,f.y,aa.y)*resolve;
    float ceiling=normBand(.76,.86,f.y,aa.y)*resolve;
    float blind=smoothstep(room*.53+.29-aa.y,room*.53+.29+aa.y,f.y)*resolve;
    float tilt=clamp(dot(acrossPane,eye)/max(.28,dot(n,eye)),-1.8,1.8);
    float roomDivider=lightLine((q.x+tilt*(1.-f.y)*.6)/2.7,.025)*resolve;
    float inner=1.-.32*roomDivider-.34*blind-.38*transom;
    float coating=mix(.34,.6,seed);
    if(curtain){
      vec3 blue=mix(vec3(.022,.095,.153),vec3(.051,.126,.173),seed);
      vec3 back=mix(.42*diffuseColor.rgb,blue,.7);
      back*=mix(.61,1.,low)*(.86+.22*mix(.52,room,resolve));
      back+=vec3(.073,.077,.075)*blind*(.42+.52*room);
      back*=1.-.53*transom-.2*roomDivider;
      diffuseColor.rgb=mix(diffuseColor.rgb,back,glass);
      lamp*=mix(.67,.78*inner+.30*ceiling,d);
      lampTint=mix(lampTint,vec3(1.14,.72,.37),.24*room);
      coating=(.36+.23*grazing)*(.78+.22*low)*(1.-.39*transom-.21*blind);
    }else{
      diffuseColor.rgb*=1.-.18*glass*blind;
      lamp*=1.-.33*glass*blind;
      coating=.06+.095*grazing;
    }
    vec3 reflected=sky*mix(vec3(.70,.94,1.04),vec3(.92,.95,.91),seed);
    reflected*=coating*mix(.91,1.06,mix(.5,occupied,resolve));
    // Preserve reflected radiance on shaded faces. It does not receive
    // a second layer of local directional lighting or shadow.
    glazingRadiance=reflected*glass*(1.-.48*sceneryDarkness);
    reflection=vec3(0.);
  }
`;

// Same waterline and shelf as the pool mesh. Integrate two crossing wave
// trains and fade the short ripples when their period becomes subpixel.
export const shadePool = `
  vec2 xz=scenePos.xz;
  vec3 eye=normalize(cameraPosition-scenePos);
  float scale=max(length(dFdx(xz)),length(dFdy(xz)));
  float fine=1.-smoothstep(.08,.36,scale);
  float wide=1.-smoothstep(.28,1.24,scale);
  vec2 flow=vec2(dot(xz,vec2(.82,.57)),dot(xz,vec2(-.57,.82)));
  float a=sin(flow.x*3.2+flow.y*1.3-rippleSeconds*1.73+.52*sin(flow.y*2.4));
  float b=cos(flow.y*5.7+flow.x*1.6+rippleSeconds*2.12+.78*a);
  vec2 ripple=wide*vec2(.028*a+.014*b,.019*b-.018*a)
              +fine*.023*sin(flow*17.+rippleSeconds*3.3+b);
  vec3 normalWater=normalize(vec3(ripple.x,1.,ripple.y));
  vec3 ray=reflect(-eye,normalWater);
  float fresnel=.15+.70*pow(1.-clamp(dot(eye,normalWater),0.,1.),3.);
  vec3 incoming=cityRadiance(scenePos,ray,1.);
  float sunSpot=pow(max(0.,dot(normalWater,normalize(citySun+eye))),540.);
  diffuseColor.rgb*=vec3(.7,.77,.72)*(1.-.57*fresnel)*(1.+.09*a*b*wide);
  accent+=incoming*fresnel+vec3(1.5,1.19,.82)*sunSpot*(1.-facadeCover)*smoothstep(.02,.32,citySun.y);
  glass=.81;
`;

export const rainReflections = `
  if(wetPaving>.01 && streetLevel){
    vec3 eye=normalize(cameraPosition-scenePos);
    float wetRange=1.-smoothstep(145.,620.,distance(scenePos,cameraPosition));
    float shine=wetRange*wetPaving*(.09+.64*pow(1.-max(eye.y,0.),3.));
    if(shine>.003){
      vec2 rainCell=scenePos.xz*mat2(.31,.12,-.12,.31);
      float spread=.60+.28*sin(rainCell.x+.94*sin(rainCell.y*1.6))+.12*cos(rainCell.y*3.7);
      vec3 ray=reflect(-eye,vec3(0.,1.,0.));
      accent+=cityRadiance(scenePos,ray,wetRange)*shine*spread;
    }
  }
`;
