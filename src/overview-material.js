import {DoubleSide, MeshStandardMaterial} from 'three';
import {islandShadeGLSL} from './island-shade.js';
import {projectedPixels} from './streaming/distance.js';
import {litSurface as style} from './scenery-mesh.js';
import {residentialFacades as home} from './residential-facades.js';
import {garden, apron} from './residential/court-finish.js';

// Keep the normal lighting, fog and cloud shadows, but stop resolving
// individual rooms, blinds, tile joints and inscriptions from kilometres up.
// Reserve 600 m for hills and towers when estimating the nearest facade.
export function overviewAvailable(camera, height, darkness) {
  return camera.isPerspectiveCamera && camera.position.y >= 3000 && height > 0 &&
    darkness === 0 && projectedPixels(4, camera.position.y - 600, camera.getEffectiveFOV(), height) <= 1;
}

export function overviewMaterial(occlusion) {
  const material = new MeshStandardMaterial({
    vertexColors: true, roughness: .76, metalness: .08, side: DoubleSide,
  });
  material.name = '厦门全景 · 远距街区';
  material.customProgramCacheKey = () => 'city-overview';
  material.onBeforeCompile = shader => {
    shader.uniforms.islandShade = {value: occlusion};
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 surfaceData;
        flat varying vec2 finish;
        varying vec3 cityPosition;
        varying vec3 cityNormal;
        varying float wallHeight;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        finish=surfaceData;
        cityPosition=(modelMatrix*vec4(position,1.)).xyz;
        cityNormal=mat3(modelMatrix)*normal;
        wallHeight=uv.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        flat varying vec2 finish;
        varying vec3 cityPosition;
        varying vec3 cityNormal;
        varying float wallHeight;
        uniform sampler2D islandShade;
        ${islandShadeGLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int k=int(finish.x+.5);
        float seed=finish.y;
        float glass=0.;
        vec3 skyReturn=vec3(0.);
        bool house=k>=${home.low} && k<=${home.tower};
        bool curtain=k==2 || k==6 || k==${style.office};
        if(house || curtain || k==1 || k==3 || k==4 || k==20 || k==${style.islandHouse}){
          // The same distant glass coverage as archMaterial, averaged over
          // a full bay. Keep glazing blue even on the shaded side of a tower.
          glass=house ? (k==${home.low}?.13:k==${home.walkup}?.19:k==${home.slab}?.32:.25) : (curtain?.71:.28);
          vec3 eye=normalize(cameraPosition-cityPosition);
          float grazing=pow(1.-min(1.,abs(dot(eye,normalize(cityNormal)))),3.);
          float low=smoothstep(.4,18.,wallHeight);
          vec3 tint=curtain ? mix(vec3(.022,.095,.153),vec3(.051,.126,.173),seed) :
            diffuseColor.rgb*.20+vec3(.045,.074,.098);
          diffuseColor.rgb=mix(diffuseColor.rgb,tint,glass);
          diffuseColor.rgb*=mix(house?.74:.56,1.,smoothstep(0.,house?3.2:12.,wallHeight));
          float coating=curtain ? (.36+.23*grazing)*(.78+.22*low) : .06+.095*grazing;
          skyReturn=vec3(.24,.40,.59)*mix(vec3(.70,.94,1.04),vec3(.92,.95,.91),seed)*glass*coating;
        }
        if(k==16 || k==${style.glazedTile}) diffuseColor.rgb*=.935;
        bool court=k==${garden} || k==${apron};
        if(cityNormal.y>.62 && (court || k==17 || k==${style.sideLane} || k==${style.road} ||
          k==${style.avenue} || k==${style.streetAsphalt} || k==${style.lianqianLED} ||
          k==${style.carriageway} || k==${style.northLanes} || k==${style.hubinAvenue})){
          float shade=texture2D(islandShade,islandShadeUV(cityPosition.xz)).r;
          diffuseColor.rgb*=mix(1.,shade,court?.96:.78);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.26,glass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=skyReturn;`);
  };
  return material;
}

// Scope the substitution to a synchronous draw. The streaming providers
// own their original materials and must never dispose the shared variant.
export function drawOverview(group, city, overview, draw) {
  const changed = [];
  try {
    group.traverseVisible(mesh => {
      if (mesh.material === city && mesh.geometry?.attributes.surfaceData) {
        changed.push(mesh);
        mesh.material = overview;
      }
    });
    return draw();
  } finally {
    for (const mesh of changed) mesh.material = city;
  }
}
