import { buildPianoGarden, pianoGardenCrowns } from './gulangyu-piano-garden.js';
import terraceMesh from './gulangyu-huangyan-terrace.json' with { type: 'json' };
import { buildHuangyanTerrace, slopeCrowns } from './gulangyu-huangyan.js';
import huangyan from './gulangyu-huangyan-layout.json' with { type: 'json' };
import { longtouGarden, longtouGardenCrown } from './gulangyu-longtou-block.js';
import { box, prism, groundY } from './scenery-mesh.js';
import { localFrame, paveFootprint, rect } from './landmark-forms.js';

// Wall ends are separate surveyed chains. The 3 m opening is intentionally
// left between them. The other two ways are the terrace's retaining faces.
export const laneWalls = [
  // Visible short courtyard returns beside the west row; shaded gaps stay open.
  {height:.74, points:[[-6856.2,3330.7],[-6851.3,3332.8]]},
  {height:.74, points:[[-6843.7,3353.4],[-6842.34,3351.94]]},
  {way:1526504620,height:1.05,points:huangyan.walls[0]},
  {way:1526504621,height:.85,points:huangyan.walls[1]},
  {way:1526130396, height:1.55, points:[[-6154.37,3221.29],[-6148.41,3218.33]]},
  {way:1526130397, height:1.55, points:[[-6145.72,3217],[-6143.57,3215.93],[-6140.34,3221.72]]},
  {way:1526130398, height:.82, points:[[-6153.36,3257.95],[-6168.06,3241.71],[-6186.69,3258.53]]},
  {way:1526130404, height:.78, points:[[-6136.11,3272.69],[-6137.74,3268.96],[-6137.33,3263.3]]},
];

export function masonryEdge(batch,geo,obstacles,a,b,height,thickness=.48) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const frame=localFrame(a,Math.atan2(dz,dx));
  const blocks=Math.ceil(length/1.65);
  for(let i=0;i<blocks;i++){
    const span=length/blocks;
    const ring=rect(frame,(i+.5)*span,0,span,thickness);
    const y=groundY(geo,...frame((i+.5)*span,0)), top=y+height;
    const foot=Math.min(...ring.map(p=>groundY(geo,...p)))-.15;
    prism(batch,ring,foot,top,i%3===0?'#aaa18c':'#b0a994',null,13);
    const cap=rect(frame,(i+.5)*span,0,span,thickness+.055);
    prism(batch,cap,top,top+.085,'#b4ab96','#c1bba7',13);
    obstacles.add(cap,top+.085);
  }
}

// Canopy centres read against the 2025-03-20 imagery, with heights estimated.
// Each replaces nearby generic cover. Use only patches clear of built roofs.
const neicuoCrowns=[[-6871,3347,7.8],[-6863,3350,8.6],[-6858,3357,7.4],[-6848,3358,6.8]];
export const laneCrowns = [
  ...neicuoCrowns, ...pianoGardenCrowns,
  ...slopeCrowns, longtouGardenCrown,
  [-6249,3582,6.7],[-6159,3211,6.8],[-6178,3193,8.4],
  [-6400,3446,6.4],[-6467,3451,7.7],[-6400,3424,8.5],
];
// Visible ground inside the green edges, inset from the mapped alley and the
// reviewed house footprints. Shaded margins are approximated without a kerb.
export const lanePlantingGround = [
  longtouGarden,
  [[-6872,3349],[-6866,3347],[-6862,3349],[-6854,3353],[-6847,3358],[-6842,3362],[-6855,3372],[-6862,3369]],

  [[-6252,3579],[-6249.5,3576.8],[-6247.4,3578],[-6247,3582],[-6248.2,3585],[-6251.2,3583.3]],
  [[-6473,3445],[-6467.8,3444],[-6465.2,3448],[-6465.8,3452],[-6468.5,3456],[-6471.3,3453.5]],
];
export const replacesLaneCanopy = (x,z) => (x > -6132 && x < -6074 && z > 4288 && z < 4340 &&
    pianoGardenCrowns.some(([cx,cz,size]) => Math.hypot(cx-x,cz-z)<size*.74)) || (x < -6838 && x > -6882 && z > 3338 && z < 3370 &&
    neicuoCrowns.some(([cx,cz,size]) => Math.hypot(cx-x,cz-z)<size*.74)) || x>=-6480 && x<=-5938 && z>=3184 && z<=3981 &&
  laneCrowns.some(([cx,cz,size]) => Math.hypot(cx-x,cz-z)<size*.74);

export function buildLaneEdges(batch,geo,obstacles,plantings) {
  buildPianoGarden(batch,geo,obstacles);
  buildHuangyanTerrace(batch,geo,terraceMesh);
  for(const wall of laneWalls)
    for(let i=1;i<wall.points.length;i++)
      masonryEdge(batch,geo,obstacles,wall.points[i-1],wall.points[i],wall.height);

  // The mapped gate separates Bishan Road from a private lane. Its leaf
  // position is unknown. Show the jambs and reveal, leaving the passage clear.
  const gate=[-6410.64,3446.84], frame=localFrame(gate,.013);
  for(const side of [-1,1]){
    const [x,z]=frame(side*1.35,0), y=groundY(geo,x,z);
    box(batch,x,z,.38,.48,y-.24,y+1.6,'#ac9f8b','#c0b29e',13,0,.013);
    const cap=rect(frame,side*1.35,0,.48,.56);
    prism(batch,cap,y+1.6,y+1.72,'#b6ac99','#c8bcaa',13);
    obstacles.add(cap,y+1.72);
  }
  for(const ring of lanePlantingGround)
    paveFootprint(batch,ring,(x,z)=>groundY(geo,x,z)+.075,'#72795d',2,0);
  for(const [x,z,size] of laneCrowns)
    plantings?.push([x,groundY(geo,x,z)-.06,z,size,4,.54]);
}
