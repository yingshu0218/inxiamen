import * as THREE from 'three';
import { up } from './landmark-forms.js';

export function addVenueSigns(parent, signs, maxSize = 4096) {
  const lettering = signs.filter(({ ink }) => ink);
  const labels = new Map();
  for (const { label, ink } of lettering) labels.set(label, ink);

  // Keep lettering in one draw call, packing the cells close to a square.
  // A single column of 72 labels exceeds an 8192-pixel texture limit.
  const width = 1024, height = 128;
  const columns = Math.max(1, Math.ceil(Math.sqrt(labels.size * height / width)));
  const rows = Math.max(1, Math.ceil(labels.size / columns));
  const atlasWidth = columns * width, atlasHeight = rows * height;
  const scale = Math.min(1, maxSize / Math.max(atlasWidth, atlasHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(atlasWidth * scale);
  canvas.height = Math.floor(atlasHeight * scale);
  const cells = new Map();
  const context = canvas.getContext('2d');
  if (scale < 1) context.scale(canvas.width / atlasWidth, canvas.height / atlasHeight);
  context.font = 'bold 101px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [label, ink] of labels) {
    const column = cells.size % columns, row = Math.floor(cells.size / columns);
    context.fillStyle = ink;
    context.fillText(label, width * (column + .5), height * (row + .52), width - 30);
    const textWidth = Math.min(context.measureText(label).width, width - 30) / width;
    const pad = .5 - textWidth * .5 - .012;
    cells.set(label, {
      left: (column + pad) / columns, right: (column + 1 - pad) / columns,
      low: 1 - (row + 1) / rows, high: 1 - row / rows,
    });
  }

  const positions = [], uvs = [], indices = [];
  for (const { label, a, b, y, height } of lettering) {
    const {left, right, low, high} = cells.get(label), first = positions.length / 3;
    positions.push(...up(a, y), ...up(b, y), ...up(b, y + height), ...up(a, y + height));
    uvs.push(left, low, right, low, right, high, left, high);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map: texture, alphaTest: .32, side: THREE.DoubleSide, roughness: .65,
    emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: .08,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '岛内地标标识';
  parent.add(mesh);
  return { texture, update(night) { material.emissiveIntensity = .08 + .28 * night; } };
}
