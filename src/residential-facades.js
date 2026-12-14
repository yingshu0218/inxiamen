export const residentialFacades = Object.freeze({ low: 89, walkup: 90, slab: 91, tower: 92 });
export const residentialFloorPitch = Object.freeze({ low: 3.2, walkup: 2.85, slab: 2.98, tower: 3.08 });

function profiledStyle(profile) {
  return profile && Object.hasOwn(residentialFacades, profile.type) ? residentialFacades[profile.type] : null;
}

export function residentialWallUvHeight(style, profile) {
  const count = profile?.floorCount;
  const knownStyle = profiledStyle(profile);
  if (knownStyle === null || style !== knownStyle || !Number.isInteger(count) || count < 1) return undefined;
  return count * residentialFloorPitch[profile.type];
}

// These styles describe facade proportions. They do not change building geometry.
export function ordinaryResidentialStyle(building, area, profile) {
  const { height, rings: [ring], use, residentialFinish, base, streetFrontage, interpreted } = building;
  if (base || streetFrontage || (use !== 1 && !residentialFinish)) return null;
  const measuredStyle = profiledStyle(profile);
  if (measuredStyle !== null) return measuredStyle;
  if (interpreted) return null;
  if (height < 5) return null;
  if (height < 16 && area < 160) return residentialFacades.low;
  if (height < 23) return residentialFacades.walkup;
  if (height >= 70) return residentialFacades.tower;

  let longest = 0, axisX = 1, axisZ = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length > longest) {
      longest = length;
      axisX = dx / length;
      axisZ = dz / length;
    }
  }
  let alongMin = Infinity, alongMax = -Infinity, acrossMin = Infinity, acrossMax = -Infinity;
  for (const [x, z] of ring) {
    const along = axisX * x + axisZ * z, across = axisX * z - axisZ * x;
    alongMin = Math.min(alongMin, along);
    alongMax = Math.max(alongMax, along);
    acrossMin = Math.min(acrossMin, across);
    acrossMax = Math.max(acrossMax, across);
  }
  return alongMax - alongMin > Math.max(27, (acrossMax - acrossMin) * 1.9)
    ? residentialFacades.slab : residentialFacades.tower;
}
