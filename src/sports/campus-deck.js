import { cylinder, litSurface, prism } from '../scenery-mesh.js';

export function renderCampusDeck(batch, groundAt, deck, level, obstacles) {
  const underside = level - deck.thickness;
  prism(batch, deck.corners, underside, level, '#d4d1c5', '#d2cec0', litSurface.paleStone);

  for (const [x, z] of deck.piers) {
    cylinder(batch, x, z, groundAt(x, z) - 0.3, underside, 0.53, 0.53, '#b7b7ab', 8);
  }

  if (batch.landmarkTier === 0) obstacles.add(deck.corners, level);
}
