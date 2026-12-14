import { localFrame, rect } from '../landmark-forms.js';
import blocks from './blocks.json';

export const talentBlocks = blocks;
export const talentPortals = [
  { id: 'metro-1', center: [-2705.67, -1284.97], angle: 1.26, width: 4.1, depth: 3.4, rise: 4.6, lift: true },
  { id: 'metro-2', center: [-2658.4, -1271.4], angle: 1.23, width: 16.8, depth: 5.4, rise: 3.45, entranceEnd: 1 },
  { id: 'metro-3', center: [-2770, -1398], angle: 1.23, width: 14.2, depth: 5.7, rise: 6.55, entranceEnd: -1, stoneAttic: true },
  { id: 'metro-4', center: [-2681.9, -1437.2], angle: -.29, width: 21, depth: 6.2, rise: 3.5 },
];
export const talentKiosk = { id: 'market-service-kiosk', ring: [[-2771,-1389],[-2765,-1391],[-2760,-1380],[-2766,-1377]], height: 3.2 };
export const talentTowers = [
  { id: 'novotel', label: '厦门中心诺富特酒店', center: [-2726,-1160], angle: 1.265,
    baseSize: [67,45], towerSize: [53,30], topSize: [29,19], heights: [11.4,74,78.2],
    glass: '#738a94', masonry: '#c4c0b3', roof: '#b7bbb7' },
  { id: 'yuelu', label: '岳鹭广场南塔', center: [-2700,-1084], angle: 1.265,
    baseSize: [72,58], towerSize: [45,37], topSize: [25,18], heights: [13.2,82,86.8],
    glass: '#617f8c', masonry: '#b1b1a7', roof: '#a5b2b4' },
];

export const talentBus = { id: 'talent-bus', center: [-2735,-1354], angle: 1.165, width: 16, depth: 2.25 };
export const talentBridge = {
  axis: [[-2707,-1269],[-2667,-1282]], width: 3.6,
  landings: [[[-2712,-1282],[-2707,-1269]], [[-2667,-1282],[-2660,-1262]]],
  clearHeight: 5.15,
};

const walk = (id, path, width, tint = '#b7b0a4') => ({ id, path, width, tint });
export const talentWalks = [
  walk('market-inner-court', [[-2932,-1298],[-2877,-1315],[-2821,-1334],[-2782,-1346]], 3.2, '#c2b9a7'),
  walk('market-east-gate', [[-2782,-1346],[-2750,-1357],[-2742,-1352],[-2738,-1345]], 2.6),
  walk('bus-to-market-driveway', [[-2738,-1345],[-2744,-1358]], 2.4),
  walk('market-driveway-to-exit-3', [[-2749,-1370],[-2752,-1382],[-2760,-1393],[-2765,-1399.5]], 2.4),
  walk('bus-to-exit-1', [[-2738,-1345],[-2729,-1326],[-2719,-1301],[-2712,-1284],[-2710,-1276]], 2.5),
  walk('east-exit-and-housing', [[-2662.5,-1257],[-2665,-1278],[-2668,-1298],[-2675,-1316]], 2.6),
  walk('xianyueli-footway-connection', [[-2662.5,-1257],[-2649,-1257]], 1.65),
  walk('east-north-frontage', [[-2675,-1316],[-2684,-1345],[-2690,-1370],[-2697,-1396],[-2697,-1411],[-2690,-1425]], 2.7),
  walk('market-west-gate', [[-2932,-1298],[-2937,-1294],[-2935,-1285],[-2930,-1278]], 2.8),
  walk('jin-qiao-east-pavement', [[-2941,-1323],[-2936,-1309]], 2.5),
  walk('jin-qiao-west-shoulder', [[-2953.4,-1306.8],[-2951.8,-1307.35]], 2.1),
  walk('jin-qiao-east-shoulder', [[-2947.04,-1308.2],[-2945,-1308.35],[-2938,-1309],[-2934,-1304],[-2928,-1299]], 2.8),
  walk('west-gate-to-court', [[-2928,-1299],[-2921,-1301.4]], 2.6),
  walk('jin-qiao-market-west-south', [[-2933,-1300],[-2929,-1288],[-2923,-1266],[-2917,-1255],[-2915,-1246]], 2.5),
  walk('boshi-jin-qiao-frontage', [[-2958,-1319],[-2951,-1298],[-2944.5,-1275],[-2940.5,-1262]], 2.2),
  walk('west-south-frontage', [[-2707,-1268],[-2700,-1247],[-2693,-1222],[-2697,-1197]], 2.5),
  walk('west-bridge-ground-approach', [[-2707,-1268],[-2709.8,-1275.8],[-2712,-1284]], 2.6),
  walk('west-bridge-side-passage', [[-2707,-1268],[-2710.8,-1268],[-2714.5,-1279],[-2714.4,-1283.5],[-2712,-1284]], 2.0),
  walk('yuelu-facing-hubin', [[-2697,-1197],[-2687,-1174],[-2672,-1134],[-2654,-1090],[-2647,-1063]], 3.1),
];

export const talentForecourts = [
  { id:'west-court-paved-approach', ring:[[-2906,-1318],[-2895,-1320.7],[-2894.5,-1318.6],[-2905.4,-1315.7]], color:'#a7a49b' },
  { id:'north-hall-approach', ring:[[-2921,-1317],[-2900,-1323],[-2820,-1346.7],[-2809,-1349.7],[-2808,-1348.3],[-2920,-1314]], color:'#bfb7ac' },
  { id:'market-south-apron', ring:[[-2910,-1254],[-2817,-1281],[-2813,-1282.2],[-2811,-1276.2],[-2908,-1248]], color:'#bab2a5' },
  { id:'west-pocket', ring:[[-3007,-1298],[-2988,-1303],[-2979,-1284],[-2996,-1278]], color:'#818c6d' },
  { id:'metro-4-garden-edge', ring:[[-2700,-1423],[-2670,-1431],[-2668,-1427],[-2697,-1418]], color:'#778d66' },
];

// Flush tie-ins to the existing, separately streamed paving. The bridge stair
// and the metro thresholds are outside these grading areas.
export const talentPavementJoins = [
  [-2952.09,-1307.23], // Jin Qiao Road, west carriageway edge
  [-2946.84,-1308.20], // Jin Qiao Road, east carriageway edge
  [-2936.00,-1306.50], // paved turn into the market west gate
  [-2931.75,-1302.13], // western end of the market entry paving
  [-2738.48,-1345.83], // market forecourt to the bus footway
  [-2730.61,-1329.40], // older bus-to-metro sidewalk
  [-2896.37,-1319.15], // western end of the open parking aisle
];

export const talentRect = (part, w, d) => rect(localFrame(part.center,part.angle),0,0,w,d);
export const talentFootprints = [
  ...talentBlocks.map(({ id,rings }) => ({ id,rings })),
  ...talentTowers.map(t => ({ id:t.id, rings:[talentRect(t,...t.baseSize)] })),
  ...talentPortals.map(p => ({ id:p.id, rings:[talentRect(p,p.width,p.depth)] })),
  { id:talentKiosk.id, rings:[talentKiosk.ring] },
];
