import mesh from './gulangyu-neicuo-paving.json' with { type: 'json' };

// The lanes enter Kangtai Road at a shallow angle. Their combined footprint
// is cut into disjoint paving finishes, sampled on the same terrain grid.
export function drawNeicuoPaving(batch,geo) {
  const vertices=mesh.vertices.map(([x,z])=>[x,geo.heightAt(x,z)+.39,z]);
  for(const [color,indices] of Object.entries(mesh.surfaces)){
    for(let i=0;i<indices.length;i+=3){
      const triangle=[vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
      batch.top(triangle,color,color==='#73736b'?7:17);
    }
  }
}
