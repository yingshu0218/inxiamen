// OSM 164652576 follows the bends visible on the 2025-03-20 Vantor image.
// Keep the road stream as the only producer of the pedestrian surface.
export const longtouSections = [
  ['-5938,3784,-5947,3762',2.45,[[-5941.23,3772.13]]],
  ['-5947,3762,-5944,3724',2.45,[[-5946.17,3756.66],[-5945,3735]]],
  ['-5944,3724,-5946,3680',3.3,[[-5944,3708],[-5943.99,3700.31]]],
  ['-5946,3680,-5940,3674',3.8,[]],
  ['-5940,3674,-5846,3632',3.8,[[-5924.59,3665.89],[-5892,3653]]],
];

// The shorter export retraces the main line as far as the existing bend
// towards the ferry. Its initial four metres also retrace the south arm.
export const longtouRetraced = [
  '-5900,3632,-5858,3615', // Shorter export of the same east-side footway.
  '-5892,3653,-5906,3615', // Simplified duplicate of the north-going lane.
  '-5945,3684,-5946,3680','-5946,3680,-5924,3666',
  '-5924,3666,-5846,3632','-5846,3632,-5833,3615',
];

// OSM 641097257 is a single corner building. The two tiled wings share the
// existing wall and turn with the street; their ridge follows the elbow.
const cornerPerimeter=[
  [-5930.5,3702],[-5930.5,3684.5],[-5928.5,3681.5],[-5917.5,3677],
  [-5921.5,3668.5],[-5935,3674.5],[-5938,3678],[-5939.5,3681],[-5939.5,3702],
];
export function longtouCorner(ring){
  return ring.length===cornerPerimeter.length && cornerPerimeter.every(([x,z])=>
    ring.some(p=>p[0]===x && p[1]===z));
}
export function drawLongtouRoof(batch,ring,eaves,top,seed){
  const perimeter=cornerPerimeter.map(([x,z])=>ring.find(p=>p[0]===x && p[1]===z));
  const inner=perimeter.slice(0,4);
  const outer=perimeter.slice(4).reverse();
  inner.splice(3,0,inner[2].map((n,i)=>n*.74+inner[3][i]*.26));
  const roofPoint=(p,y)=>[p[0],y,p[1]];
  const ridge=inner.map((p,i)=>roofPoint(p.map((v,j)=>(v+outer[i][j])/2),top));
  for(let i=1;i<ridge.length;i++)for(const side of [inner,outer])
    batch.top([roofPoint(side[i-1],eaves),ridge[i-1],ridge[i],roofPoint(side[i],eaves)],'#ac6b50',16,seed);
  for(const i of [0,ridge.length-1]){
    const face=[roofPoint(inner[i],eaves),ridge[i],roofPoint(outer[i],eaves)];
    batch.face(i===0?face.toReversed():face,'#bd9c82');
  }
}

// Unplanted street and neighbouring shop walls are clipped from way 641097297.
export const longtouGarden=[
  [-5949.45,3778.91],[-5942.49,3784.33],[-5941.86,3783.40],[-5941.32,3779.82],
  [-5942.56,3774.96],[-5943.17,3772.97],[-5943.46,3772.45],[-5945.22,3773.39],[-5950.25,3776.41],
];
export const longtouGardenCrown=[-5945.1,3778.2,5.1];

// OSM 164652576 and its at-grade side streets. Trim each arm back before
// joining its two full-width edge vertices to the common intersection.
export function registerLongtouJunctions(junction){
  junction([-5938,3784],[[[-5941.23,3772.13],2.45],[[-5988,3853],4.35],[[-5897,3759],4.35]],'-5938,3784,-5947,3762',4.2,'#a59d90');
  junction([-5944,3708],[[[-5944,3724],3.3],[[-5943.99,3700.31],3.3],[[-6011,3637],2.05],[[-5930,3714],4.35]],'-5944,3724,-5946,3680',4.5,'#a59d90');
  junction([-5946,3680],[[[-5943.99,3700.31],3.3],[[-5940,3674],3.8],[[-6000,3623],4.35]],'-5946,3680,-5940,3674',4.0,'#a59d90');
  junction([-5892,3653],[[[-5924.59,3665.89],3.8],[[-5846,3632],3.8],[[-5900,3632],4.35]],'-5940,3674,-5846,3632',4.0,'#a59d90');
  junction([-5840,3624],[[[-5846,3632],2.05],[[-5831,3613],2.05],[[-5834,3628],4.35],[[-5848,3611],2.05]],'-5846,3632,-5831,3613',3.3,'#a59d90');
  junction([-5897,3759],[[[-5938,3784],4.35],[[-5877,3742],4.35],[[-5848,3816],4.35],[[-5915,3733],4.35]],'-5897,3759,-5915,3733',4.8,'#b8ae9c');
  junction([-5900,3632],[[[-5892,3653],4.35],[[-5921,3573],4.35],[[-5848,3611],2.05]],'-5900,3632,-5848,3611',3.6,'#b8ae9c');
  junction([-5848,3611],[[[-5900,3632],2.05],[[-5871,3554],2.05],[[-5840,3624],2.05]],'-5848,3611,-5840,3624',3.3,'#b8ae9c');
  junction([-5945,3735],[[[-5946.17,3756.66],2.45],[[-5944,3724],2.45],[[-5991,3759],2.05]],'-5947,3762,-5944,3724',3.5,'#a59d90');
}

// Wider side streets retain their pale margins as two bands of the same slab.
export const longtouWideArms = new Set([
  '-5988,3853,-5938,3784','-5938,3784,-5877,3742','-5930,3714,-5944,3708',
  '-5946,3680,-6000,3623','-5892,3653,-5921,3573','-5834,3628,-5840,3624',
  '-5848,3816,-5897,3759','-5897,3759,-5915,3733','-5826,3658,-5834,3628',
]);
