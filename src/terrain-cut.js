function splitAtEdge(polygon, distance) {
  const inside = [], outside = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const da = distance(a), db = distance(b);
    if (da >= 0) inside.push(a);
    else outside.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      const q = a.map((v, k) => v + (b[k] - v) * t);
      inside.push(q);
      outside.push(q);
    } else if (da === 0) {
      outside.push(a);
    }
  }
  return { inside, outside };
}

// Subtract a convex XZ opening while retaining the original interpolated elevations.
export function subtractTerrainCut(polygon, edges) {
  const remainder = [];
  let inside = polygon;
  for (const edge of edges) {
    const split = splitAtEdge(inside, edge);
    if (split.outside.length >= 3) remainder.push(split.outside);
    inside = split.inside;
    if (inside.length < 3) break;
  }
  return remainder;
}
