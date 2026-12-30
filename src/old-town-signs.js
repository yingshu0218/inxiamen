import * as THREE from 'three';
import { up } from './landmark-forms.js';

// Each cell has its own painted background and inset lettering. Share a draw
// across shop fascias, hotel lettering and the two ferry assembly halls.
export const signRows = ['厦门轮渡', '1号候船厅', '2号候船厅', '鹭江宾馆', '中山路', '花生汤', '茶莊', '餅舖', '海味行', '鹭江道', '厦门广播电视中心', '湖滨北路', '体育中心', '广电中心', '中国电信', '滨北手机城'];
export function addOldTownSigns(parent, signs, atlas) {
  const positions = [], uvs = [], indices = [];
  for (const {label, a, b, y, height} of signs) {
    const row = signRows.indexOf(label);
    if (row < 0) continue;
    const first = positions.length / 3;
    positions.push(...up(a,y), ...up(b,y), ...up(b,y+height), ...up(a,y+height));
    const low = 1-(row+1)/signRows.length + .001, high = 1-row/signRows.length - .001;
    uvs.push(.003,low, .997,low, .997,high, .003,high);
    indices.push(first,first+1,first+2, first,first+2,first+3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({map:atlas, emissiveMap:atlas, emissive:0xffffff, emissiveIntensity:0, roughness:.73, side:THREE.DoubleSide});
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = '老城、轮渡与湖滨街区招牌'; parent.add(mesh);
  return night => { material.emissiveIntensity = .05 + .95*night; };
}

export const districtSigns = [
  ['禹悦汇','#78475a','#ffe1d1'], ['罗宾森广场','#4f615b','#eee7d5'],
  ['梧村汽车站','#3f5761','#eee7d5'], ['梧村小学','#644940','#eee7d5'],
  ['BRT 火车站','#314d62','#eee7d5'], ['东南亚大酒店','#696455','#eee7d5'],
  ['三丘田码头','#405e5c','#efcf8e'], ['钢琴码头','#50635e','#efcf8e'],
  ['内厝澳码头','#74614e','#efcf8e'], ['厦门第一码头','#405e5c','#efcf8e'], ['艺术西区','#333d39','#efcf8e'],
  ['厦门市人才服务中心','#234967','#fff8e6'], ['厦门人力资源市场','#215454','#fff8e6'],
  ['岳鹭广场','#433533','#ffe2a1'], ['NOVOTEL','#192e55','#ffffff'],
  ...[1,2,3,4].map(n => [`地铁 ${n}号口`,'#8a2424','#ffffff']),
  ['人才中心','#124e40','#fff8e6'],
  ['沙坡尾','#824336','#fff3ce'], ['沙坡尾避风坞','#245955','#f9e5b5'], ['大学路','#385861','#fff1cb'],
];

export function addDistrictSigns(parent, signs) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128 * districtSigns.length;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  for (const [i,[label,background,ink]] of districtSigns.entries()) {
    const row=128*i;
    ctx.fillStyle = background;
    ctx.fillRect(0,row,1024,128);
    ctx.fillStyle = ink;
    ctx.fillText(label,512,row+67);
  }
  const vertices=[],texcoords=[],indices=[];
  for (const {label,a,b,y,height} of signs) {
    const row=districtSigns.findIndex(([name])=>name===label);
    if(row<0) continue;
    const first=vertices.length/3, lo=1-(row+1)/districtSigns.length+.001, hi=1-row/districtSigns.length-.001;
    vertices.push(...up(a,y),...up(b,y),...up(b,y+height),...up(a,y+height));
    texcoords.push(.003,lo,.997,lo,.997,hi,.003,hi);
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(texcoords,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:.06,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='梧村、鼓浪屿与人才中心标识';
  parent.add(mesh);
  return {texture,update(night){material.emissiveIntensity=.08+.92*night;}};
}
