// Physical dimensions shared by the facade mesh and its floor lighting.
// The curtain uses the city's 3.85 m office grid in texture space.
export const apartmentSail = { pitch: 3.85, shoulder: 248 };
export const hotelSail = { pitch: 4.2, shoulder: 244.5 };
export const crownInset = 3.4;
export const courseStart = 2.5;
export const coursePitch = 5.35;

export const straitsGlassGLSL = `
  if(abs(kind-6.)<.25){
    bool hotel=seed>.5;
    float metres=surfaceUV.y*(hotel?${hotelSail.pitch}:${apartmentSail.pitch})/3.85;
    float sill=(hotel?${hotelSail.shoulder.toFixed(1)}:${apartmentSail.shoulder.toFixed(1)})-${crownInset};
    float crown=smoothstep(sill-.4,sill+.4,metres);
    float foot=1.-smoothstep(24.,138.,metres);
    float rail=lightLine(q.y-.08,.043);
    float post=lightLine(q.x,.031);
    float fin=lightLine(q.x/3.,.018);
    float grid=max(rail*(.63-.32*foot),max(post*.35,fin*(.24+.57*foot)));
    float panels=mix(1.,.89+.15*suite+.08*occupied,d);
    // Keep the sky and the changing shore reflected even when rooms go dark.
    diffuseColor.rgb*=mix(vec3(.39,.58,.83)*panels,vec3(.84,.97,1.1),crown);
    glazingRadiance*=vec3(.52,.76,.95)*(1.-.29*crown);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.40,.48),grid*.69);
    float course=lightLine((metres-sill-${courseStart})/${coursePitch},.088);
    float diodes=1.-.66*lightLine(surfaceUV.x/3.16,.135);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.74,.77),course*crown*.68);
    float lounge=hotel?normBand(173.,185.6,metres,1.)+normBand(189.,193.,metres,1.):0.;
    float band=hotel?normBand(sill-11.,sill-1.,metres,.6):0.;
    diffuseColor.rgb*=1.-.57*band;
    glazingRadiance*=1.-.68*band;
    lampTint=mix(vec3(1.76,.91,.39),vec3(.84,1.04,1.27),smoothstep(.72,.96,suite));
    float roomLit=mix(.45,smoothstep(.47,.66,occupied),d);
    lamp*=((.13+.72*roomLit)+.78*lounge)*(.33+.67*suite)*(1.-crown)*(1.-band);
    vec3 nightGlass=vec3(.006,.019,.061)*(.65+.35*glass+.38*fin);
    vec3 lightwell=vec3(1.26,1.56,1.93)*(.072+1.67*course*diodes+.077*fin);
    vec3 lobby=vec3(.74,.43,.18)*lounge*(.04+.41*rail+.14*suite);
    accent=(mix(nightGlass,lightwell,crown)+lobby)*sceneryDarkness;
  }
`;
