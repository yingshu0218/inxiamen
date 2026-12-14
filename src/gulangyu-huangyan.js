// Surveyed footprint keys are stable across different vertex starts and winding.
const homes=[
  {corners:[[-6418,3987],[-6406,3987],[-6406,3977.5],[-6399.5,3977.5],[-6399.5,3971.5],[-6417.5,3971]],angle:90,rise:2.3,form:'gable',tone:'terracotta',wing:true},
  {corners:[[-6368,4017],[-6366.5,4005],[-6387,4002.5],[-6388,4014.5]],angle:7,rise:2.6,form:'hip',tone:'terracotta'},
  {corners:[[-6434.5,3985],[-6430,3982.5],[-6436.5,3970.5],[-6442,3971.5]],angle:62,rise:1.05,form:'gable',tone:'weathered'},
  {corners:[[-6431,3986.5],[-6424,3994],[-6422,3992],[-6429,3984.5]],angle:47,rise:.68,form:'gable',tone:'slate'},
];
export function huangyanHome(x,z,ring){
  if(x< -6446 || x> -6363 || z<3966 || z>4020)return;
  return homes.find(h=>ring.length===h.corners.length &&
    h.corners.every(([x,z])=>ring.some(p=>p[0]===x && p[1]===z)));
}

// OSM 1243876516 is one continuous body. The west wing carries a longer
// north/south tiled roof; the shorter east return stops at the courtyard.
export function huangyanRoofParts(home){
  if(!home.wing)return;
  const [a,b,c,d,e,f]=home.corners;
  const junction=[c[0], e[1]+(f[1]-e[1])*(c[0]-e[0])/(f[0]-e[0])];
  return [
    {ring:[a,b,junction,f],axis:90,rise:2.3,color:'#a96e55'},
    {ring:[c,d,e,junction],axis:0,rise:1.15,color:'#967259'},
  ];
}

export const slopeCrowns=[
  [-6455,3940,7.2],[-6418,3940,6.3],[-6381,3973,6.3],
  [-6404,3918,5.6],[-6370,3948,6.4],[-6470,3930,7.8],
];

export function buildHuangyanTerrace(batch,geo,mesh){
  // Boundary offsets match the occupied tread or street at the same X/Z.
  // Interior vertices follow the island height field on a two-metre grid.
  const positions=mesh.vertices.map(([x,z,rise=.39])=>[x,geo.heightAt(x,z)+rise,z]);
  for(const [a,b,c] of mesh.triangles)
    batch.top([positions[a],positions[b],positions[c]],'#b7af9f',17);
}
