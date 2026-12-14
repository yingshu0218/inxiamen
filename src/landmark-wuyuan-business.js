import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { localFrame, paveFootprint, rect } from './landmark-forms.js';
import { litSurface, prism } from './scenery-mesh.js';
import { windowMullions } from './east-office-details.js';
import { shapeKey } from './survey-footprints.js';
import haifuLegacyRings from './wuyuan-business-legacy.json';

// The arena survey clips this old merged body to clear its football pitch.
// Both versions belong to the same superseded Haifu outline.
const legacyHaifuKeys = new Set(haifuLegacyRings.map(shapeKey));
export function wuyuanBusinessReserved(x,z,ring) {
  return x >= 5885 && x <= 6000 && z >= -5495 && z <= -5400 &&
    Boolean(ring && legacyHaifuKeys.has(shapeKey([ring])));
}

const finishes = {
  harbor: {glass: '#8fa6ad', stone: '#ccc6b5', roof: '#b5b7ad', rails: '#bdc6c3'},
  haifu: {glass: '#6f8998', stone: '#c4beb0', roof: '#bac4c1', rails: '#aebfbe'},
  huli: {glass: '#768b91', stone: '#b6ab99', roof: '#d3c7b1', rails: '#c0bdb0'},
  baotuo: {glass: '#7995a0', stone: '#c1c4bb', roof: '#bbc2be', rails: '#b4c3bf'},
  green: {glass: '#708e91', stone: '#aaa99a', roof: '#aebeb7', rails: '#a6bcb5'},
  tongan: {glass: '#80919d', stone: '#c4c0af', roof: '#bdc6c4', rails: '#c0c8c0'},
  wanlong: {glass: '#71858a', stone: '#c5c6bf', roof: '#c4c7bd', rails: '#aebbb7'},
  xiangan: {glass: '#8a9b9f', stone: '#d1c5ae', roof: '#bebeb3', rails: '#b8bdb5'},
};

function chamfer(frame, w, d, cut) {
  const x = w / 2, z = d / 2;
  return [[-x + cut, -z], [x - cut, -z], [x, -z + cut], [x, z - cut],
    [x - cut, z], [-x + cut, z], [-x, z - cut], [-x, -z + cut]].map(p => frame(...p));
}

const office = (id, name, center, angle, width, depth, cut, height, finish, podium, crown) => {
  const frame = localFrame(center, angle);
  return {id, name, center, frame, width, depth, height, finish, podium, crown,
    footprint: chamfer(frame, width, depth, cut),
    ground: rect(frame, podium.offset, podium.side, podium.width, podium.depth)};
};

const partSize = (width, depth, height, offset = 0, side = 0) => ({width, depth, height, offset, side});

export const wuyuanOffices = [
  office('operations-one', '五缘湾营运中心一号写字楼', [5866,-5382], -.238, 91, 26, 3.2, 48, 'harbor',
    partSize(100,33,7.3,1,.5), partSize(41,14,2.4,-5,1.1)),
  office('haifu-south', '海富中心A栋', [5991,-5419], -.292, 42, 33, 3, 89.2, 'haifu',
    partSize(50,37,12,-2,0), partSize(25,21,3.8,1,1)),
  office('haifu-north', '海富中心B栋', [5953,-5476], -.292, 47, 36, 3, 89.6, 'haifu',
    partSize(54,41,12,-1,1), partSize(29,19,4,0,-1)),
  office('huli-west', '湖里大厦西塔', [5690,-5620], -.37, 45, 37, 4.2, 85.4, 'huli',
    partSize(53,45,11.8,2,0), partSize(22,17,2.6,-1,1)),
  office('baotuo-east', '宝拓大厦', [5774,-5622], -.37, 45, 35, 3, 80, 'baotuo',
    partSize(53,44,11.8,-2,1), partSize(28,16,2.7,1,-1)),
  office('jinlv-west', '五缘·金绿广场西塔', [5853,-5639], -.395, 44, 35, 3, 81, 'green',
    partSize(52,43,9.3), partSize(29,18,3.2,1,-1.2)),
  office('jinlv-east', '五缘·金绿广场东塔', [5928,-5663], -.395, 45, 40, 4.4, 88, 'green',
    partSize(54,48,9.3), partSize(31,23,3.8,2,1)),
  office('tongan-west', '同安商务大厦一号楼', [5673,-5717], -.405, 44, 38, 4, 73.5, 'tongan',
    partSize(55,46,10.7,2,1), partSize(30,18,2.5,-1,0)),
  office('tongan-east', '同安商务大厦二号楼', [5754,-5734], -.392, 43, 36, 4, 75.6, 'tongan',
    partSize(54,47,10.7,-2,2), partSize(28,20,2.4,1,-.5)),
  office('xiangan-one', '翔安商务大厦主楼', [5848,-5747], -.34, 50, 34, 3.8, 86.8, 'xiangan',
    partSize(53,38,9.6,0,0), partSize(26,18,2.7,-3,-1)),
  office('wanlong-long', '万隆·国际广场长翼', [5953,-5563], -.275, 72, 22, 1.6, 82.4, 'wanlong',
    partSize(79,26,9.2,0,0), partSize(31,12,2.4,8,-.4)),
  office('wanlong-short', '万隆·国际广场短翼', [5921,-5524], -.275, 21, 24, 1.5, 75.5, 'wanlong',
    partSize(25,27,9.2,0,0), partSize(15,17,2.2,0,-1)),
];

const retailPodiums = [
  {id: 'huli-business-podium', name: '湖里大厦商务配套', ring: [[5723,-5635],[5736,-5639],[5744,-5613],[5732,-5609]], height: 11.8},
  {id: 'haifu-business-podium', name: '海富商务配套', ring: [[5966,-5451],[5985,-5458],[5992,-5441],[5970,-5435]], height: 11.9},
  {id: 'tongan-business-podium', name: '同安商务大厦低层配套', ring: [[5707,-5724],[5723,-5730],[5735,-5703],[5719,-5697]], height: 10.7},
];

export const wuyuanBusinessSurfaces = [
  {name: '金绿广场南侧门前铺装', ring: [[5840,-5595],[5874,-5606],[5935,-5619],[5939,-5611],[5880,-5597],[5844,-5587]], color: '#bcbcaf'},
  {name: '同安商务大厦东侧院落', ring: [[5787,-5734],[5800,-5739],[5809,-5721],[5796,-5715]], color: '#b5b1a3'},
  {name: '翔安商务大厦南侧沿轴广场', ring: [[5838,-5719],[5863,-5727],[5870,-5713],[5847,-5703]], garden: [[5846,-5718],[5855,-5721],[5859,-5713],[5850,-5710]], color: '#bcb7a6'},
  {name: '海富中心临街步行面', ring: [[5977,-5384],[6007,-5393],[6010,-5387],[5980,-5378]], color: '#c2b9a8'},
  {name: '万隆·国际广场配套步行面', ring: [[5940,-5532],[5981,-5544],[5984,-5535],[5944,-5523]], color: '#b6b0a4'},
];

export const wuyuanBusinessFootprints = [
  ...wuyuanOffices.map(({id,ground}) => ({id, rings: [ground]})),
  ...retailPodiums.map(({id,ring}) => ({id, rings: [ring]})),
];

function datum(geo, ring) {
  const samples = ring.map(p => geo.heightAt(...p)).sort((a,b) => a-b);
  return {floor: samples[samples.length >> 1], sill: samples[0] - .36};
}

function podium(batch, ring, sill, floor, high, color, roof) {
  prism(batch, ring, sill, floor + 4.1, '#738a87', null, litSurface.shopfront);
  prism(batch, ring, floor + 4.1, high, color, roof, litSurface.graniteMall);
}

function drawOffice(batch, geo, index, building, firstBuild) {
  const {frame, width, depth, height, finish, ground, footprint, crown, podium: base} = building;
  const {glass, stone, roof, rails} = finishes[finish];
  const {floor, sill} = datum(geo, ground);
  const top = floor + height, tier = landmarkTier(batch);
  podium(batch, ground, sill, floor, floor + base.height, stone, roof);
  prism(batch, footprint, floor + base.height, top - 1.1, glass, null, litSurface.office);
  prism(batch, footprint, top - 1.1, top, stone, roof, litSurface.crownMetal);
  const crownRing = rect(frame,crown.offset,crown.side,crown.width,crown.depth);
  prism(batch, crownRing, top, top + crown.height, rails, roof, litSurface.crownMetal);
  if (firstBuild) {
    index.add(ground, floor + base.height);
    index.add(footprint, top);
    index.add(crownRing, top + crown.height);
  }
  if (!tier) return;
  // Recessed lobby and pale edge rails mark the street-facing side at low altitude.
  const entry = rect(frame, base.offset, base.side + base.depth / 2 - .8, Math.min(20,width*.45), 1.4);
  prism(batch, entry, floor + .3, floor + 3.8, '#5e7779', stone, litSurface.shopfront);
  prism(batch, entry, floor + 3.8, floor + 4.2, stone, stone);
  for (const [offset, span] of [[-width*.36,width*.12],[width*.36,width*.12]]) {
    const cap = rect(frame,offset,0,span,depth-5);
    prism(batch, cap, top, top + .62, rails, roof, litSurface.crownMetal);
  }
  if (finish === 'green') {
    // The pair of roofs reads as a light equipment lattice in the dated aerial.
    const upper = top + crown.height * .56;
    for (const side of [-.375,.375]) {
      for (const offset of [-.23,-.08,.08,.23]) {
        const vent = rect(frame, offset * width, side * depth, width * .12, depth * .1);
        prism(batch, vent, top, upper, rails, '#78857d', litSurface.crownMetal);
      }
    }
  }
  if (tier === 2) windowMullions(batch, footprint, floor + base.height, top - 1.1,
    finish === 'harbor' ? 3.8 : 4.6, rails);
}

export function buildWuyuanBusiness(batch, geo, lamps, index) {
  const paving = (x,z) => Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z)) + .15;
  for (const {ring,color,garden} of wuyuanBusinessSurfaces) {
    paveFootprint(batch,ring,paving,color,2,litSurface.railPlaza);
    if(garden) paveFootprint(batch,garden,(x,z) => paving(x,z) + .08,'#7c906b',1);
  }
  for (const building of wuyuanOffices) {
    drawLandmarkPart(batch, building.name,
      (part,firstBuild) => drawOffice(part,geo,index,building,firstBuild), 4.7);
  }
  for (const {name,ring,height} of retailPodiums) {
    drawLandmarkPart(batch, name, (part,firstBuild) => {
      const {floor,sill} = datum(geo,ring);
      podium(part,ring,sill,floor,floor+height,'#bdb8a8','#b4b4a7');
      if(firstBuild) index.add(ring,floor+height);
    }, 3.1);
  }
}
