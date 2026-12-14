// This old pedestrian span crosses beside the bus stop. The 2025 aerial
// and the reopened exit 1 street footage put the span south beside exit 2.
export function replacesTalentFootbridge(kind,flags,layer,points) {
  if(kind!==-1 || flags!==1 || layer!==1 || points.length!==4) return false;
  const [ax,az,bx,bz]=points;
  return (ax===-2733 && az===-1333 && bx===-2700 && bz===-1346) ||
    (bx===-2733 && bz===-1333 && ax===-2700 && az===-1346);
}
