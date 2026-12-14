// Offline sample of the same road height field used by the ground triangles.
import { writeFileSync } from 'node:fs';
import { openWorld } from './streaming-headless-world.mjs';

const [output] = process.argv.slice(2);
if (!output) throw new Error('Provide a grid output file');
const {geo, close} = await openWorld(process.cwd(), false);
try {
  const values = new Int16Array(3000 * 3200);
  for (let j = 0; j < 3200; j++) {
    for (let i = 0; i < 3000; i++) {
      const x = i * 5 - 6500, z = j * 5 - 9500;
      values[j * 3000 + i] = geo.waterAt(x, z) ? -32768 : Math.round(geo.roadTerrainAt(x, z) * 50);
    }
  }
  writeFileSync(output, values);
} finally {
  await close();
}
