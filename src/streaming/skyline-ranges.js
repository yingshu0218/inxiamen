// The immutable triangle indices are in tile order. A hole between two
// visible spans needs one extra draw, never a copy or a GPU index upload.
// A single span stays on the normal non-grouped Three.js fast path.
export function setSkylineRanges({mesh,tiles},materials) {
  const g=mesh.geometry;
  g.clearGroups();
  let start=0, end=0;
  for(const item of tiles){
    if(!item.visible || item.from===item.end)continue;
    if(item.from!==end){
      if(end>start)g.addGroup(start,end-start,0);
      start=item.from;
    }
    end=item.end;
  }
  if(!g.groups.length){
    mesh.material=materials[0];
    g.setDrawRange(start,end-start);
  }else{
    g.addGroup(start,end-start,0);
    mesh.material=materials;
    g.setDrawRange(0,g.index.count);
  }
  mesh.visible=end>start;
}
