// Millimetre coordinates and 0.1 mm roof elevations match the source packet.
// Records are indexed by 100 m cell, with ring zero the exterior. No geometry
// residency dependency and no point arrays to instantiate on a teleport.
export function packedHeights(cells, shapes) {
  const offsets = new Map();
  for (let i=0; i<cells.length;) {
    offsets.set(cells[i], i+1);
    i += cells[i+1]+2;
  }
  return (x,z) => {
    let i = offsets.get(Math.floor(x/100)*2048+Math.floor(z/100));
    if (i===undefined) return 0;
    let height=0;
    for (let n=cells[i++]; n; n--) {
      let j=cells[i++];
      const top=shapes[j++];
      if (top<=height || x<shapes[j]/1000 || x>shapes[j+1]/1000 ||
          z<shapes[j+2]/1000 || z>shapes[j+3]/1000) continue;
      j+=4;
      const rings=shapes[j++];
      let hit=false;
      for(let r=0;r<rings;r++) {
        const end=j+1+2*shapes[j];
        let ax=shapes[end-2]/1000,az=shapes[end-1]/1000,inside=false;
        for(j++;j<end;j+=2){
          const bx=shapes[j]/1000,bz=shapes[j+1]/1000;
          if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
          ax=bx;az=bz;
        }
        hit=r===0 ? inside : !inside;
        if(!hit)break;
      }
      if(hit)height=top;
    }
    return height/10000;
  };
}
