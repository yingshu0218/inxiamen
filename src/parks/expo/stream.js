import { Group } from 'three';
import { MeshBatch, ObstacleIndex } from '../../scenery-mesh.js';
import cellData from './stream-tiles.json' with { type: 'json' };
import { expoArchitectureSites } from '../yuanbo-architecture/layout.js';
import { expoExhibitionSites } from '../yuanbo-architecture/exhibition-layout.js';
import { addVenueSigns } from '../../venue-signs.js';

const gardenTiles = cellData.map(cell => ({ ...cell, near: true, mid: true, buildings: [] }));
const architectureTiles = [...expoArchitectureSites, ...expoExhibitionSites].map(site => {
  const paths = [site.walk, site.spur].filter(Boolean);
  const pathsXZ = paths.flatMap(path => path.sections(Infinity).map(({ x, z }) => [x, z]));
  const points = [...site.footprints.flat(), ...(site.platform ?? []), ...pathsXZ];
  const xs = points.map(([x]) => x), zs = points.map(([,z]) => z);
  return { id: site.id, bounds: [Math.min(...xs)-16, Math.min(...zs)-16, Math.max(...xs)+16, Math.max(...zs)+16],
    maxY: 45, near: true, mid: true, gardens: [], buildings: [site.id] };
});
const tiles = [...gardenTiles, ...architectureTiles];

export function createExpoProvider({ geo, material, darkness }) {
  const active = new Map();
  return {
    id: 'expo',
    tiles,
    heightAt(x, z) {
      let height = 0;
      for (const [tile, obstacles] of active) {
        const [left, near, right, far] = tile.bounds;
        if (x >= left && x <= right && z >= near && z <= far) {
          height = Math.max(height, obstacles.heightAt(x, z));
        }
      }
      return height;
    },
    async load(tile, level, { signal, checkpoint }) {
      const { buildExpoGardens } = await import('./scenery.js');
      signal.throwIfAborted();
      const group = new Group();
      group.name = '园博苑 · ' + tile.id;
      const obstacles = new ObstacleIndex();
      const parts = [];
      const signs = [];
      const signGroup = new Group();
      let venueSigns;
      buildExpoGardens({ landmarkRegister(name, draw) { parts.push({ name, draw }); } },
        geo, null, obstacles, signs, null, { gardens: new Set(tile.gardens), buildings: new Set(tile.buildings) });
      const dispose = () => {
        group.traverse(mesh => mesh.geometry?.dispose());
        signGroup.traverse(mesh => mesh.material?.dispose());
        venueSigns?.texture.dispose();
      };
      try {
        const batch = new MeshBatch();
        batch.landmarkTier = level === 'near' ? 2 : 1;
        await checkpoint();
        let sliceStart = performance.now();
        for (const { draw } of parts) {
          draw(batch, true);
          if (performance.now() - sliceStart >= 2) {
            await checkpoint();
            sliceStart = performance.now();
          }
        }
        await checkpoint();
        const mesh = batch.finish(group, material, parts.length === 1 ? parts[0].name : group.name);
        if (mesh) mesh.castShadow = mesh.receiveShadow = true;
        if (signs.length) {
          venueSigns = addVenueSigns(signGroup, signs);
          signGroup.traverse(node => {
            if (node.isMesh) node.onBeforeRender = () => venueSigns.update(darkness.value);
          });
          group.add(signGroup);
        }
        signal.throwIfAborted();
        group.addEventListener('added', () => active.set(tile, obstacles));
        group.addEventListener('removed', () => {
          if (active.get(tile) === obstacles) active.delete(tile);
        });
        return { group, dispose };
      } catch (error) {
        dispose();
        throw error;
      }
    },
  };
}
