import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

// Use Three's module sources so the lobby can load math and geometry before WebGLRenderer and GLTF.
// Keep survey data with its consumers so lazy scenes stay lazy.
const shared = {entriesAware: true, entriesAwareMergeThreshold: 50_000};
const scene = {...shared, includeDependenciesRecursively: true};

export default defineConfig({
  resolve: {
    alias: [{find: /^three$/, replacement: fileURLToPath(import.meta.resolve('three/src/Three.js'))}],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            // The tower layout reads the glass dimensions at module scope.
            // Keep those constants out of the cyclic scene/landmark chunks.
            {name: 'straits', priority: 11, test: /\/src\/straits-glass\.js$/},
            // The hill attributes share a GPU buffer. Keep its three classes
            // with the renderer instead of the lobby's maths and geometry.
            {name: 'interleaved', priority: 11, test: /\/three\/src\/core\/(?:Instanced)?InterleavedBuffer(?:Attribute)?\.js$/},
            {...shared, name: 'three', priority: 10, test: /\/three\/src\//},
            {name: 'astronomy', priority: 10, test: /\/astronomy-engine\//},
            {...shared, name: 'survey', priority: 10, test: /\/src\/.*\.json$/,
              entriesAwareMergeThreshold: 150_000, maxSize: 540_000},
            {...scene, name: 'flight', priority: 4, test: /\/src\/(atmosphere|aircraft|geography)\.js$/},
            {...scene, name: 'island', priority: 3, test: /\/src\/(island-road-surface|landmark-gulangyu|gulangyu-heritage)\.js$/},
            {...scene, name: 'landmarks', priority: 2, maxSize: 480_000, test: /\/src\/scenery-landmarks\.js$/},
          ],
        },
      },
    },
  },
});
