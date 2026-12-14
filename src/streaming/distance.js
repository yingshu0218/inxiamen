// World units are metres. Use physical screen height for projection, vertical FOV in degrees.
export function projectedPixels(sizeMeters, distanceMeters, verticalFovDegrees = 55, viewportHeightPx = 900) {
  return sizeMeters * viewportHeightPx / (2 * Math.max(1, distanceMeters) * Math.tan(verticalFovDegrees * Math.PI / 360));
}

export function viewDistanceBands(verticalFovDegrees = 55, viewportHeightPx = 900) {
  const scale = Math.max(.72, Math.min(1.65, projectedPixels(1, 1, verticalFovDegrees, viewportHeightPx) / 864.45));
  return { near: 1000 * scale, mid: 4000 * scale };
}
