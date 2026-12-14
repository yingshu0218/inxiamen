import { expoGround, expoInterfaces, expoPoint } from '../layout.js';
import { measuredPath } from '../../measured-path.js';

// Horizontal observations in the common exhibition-centre frame (metres).
const axisU = expoPoint(1, 0).map((value, i) => value - expoPoint(0, 0)[i]);
const origin = expoPoint(0, 0);
export function approachUV(x, z) {
  const dx = x - origin[0], dz = z - origin[1];
  return [dx * axisU[0] + dz * axisU[1], dz * axisU[0] - dx * axisU[1]];
}

const street = (id, name, tile, width, lanes, points, kind = 'street') =>
  ({ id, name, tile, width, lanes, points, kind, line: measuredPath(points.map(p => expoPoint(...p))) });

export const approachRoads = [
  street('wuying-inner', '五营山路 · 馆侧', 'west', 11, 3,
    [[-139,367],[-138,353],[-136,250],[-138,-108],[-134,-291],[-137,-410],[-135,-472],[-130,-521],[-105,-623],[-101,-634]]),
  street('wuying-outer', '五营山路 · 奥体侧', 'west', 11, 3,
    [[-160,365],[-157,349],[-156,318],[-151,-3],[-150,-108],[-151,-463],[-141,-563],[-130,-622],[-127,-633]]),
  street('zhanhui', '展辉路 · 五营山路口', 'west', 11, 2,
    [[-336,-118],[-264,-116],[-198,-114],[-151,-112],[-137,-109]]),
  street('binhai-out', '滨海东大道 · 主路北幅', 'north', 13.6, 3,
    [[-381,-632],[-305,-638],[-229,-639],[-127,-633],[-40,-633],[88,-628],[146,-624],[209,-620],[416,-617],[523,-616],[647,-625],[794,-640],[858,-654],[934,-677],[1000,-702]]),
  street('binhai-in', '滨海东大道 · 主路南幅', 'north', 15, 3,
    [[-381,-615],[-285,-617],[-130,-616],[-75,-614],[-3,-611],[91,-606],[340,-597],[580,-593],[650,-596],[727,-607],[814,-623],[880,-642],[927,-659],[1000,-686]]),
  street('north-frontage', '刘五店路侧 · 展馆外缘服务路', 'north', 9.5, 2,
    [[-136,-463],[-112,-464],[56,-464],[209,-468],[395,-468],[584,-468],[763,-468],[904,-465],[923,-455]], 'service'),
  street('yangfan-inner', '扬帆路 · 馆侧', 'east', 10, 3,
    [[814,-623],[830,-615],[841,-600],[858,-568],[886,-523],[909,-482],[930,-441],
      [944,-390],[955,-354],[962,-312],[966,-270],[968,-138],[971,75],[973,219],[974,343],[972,354],[967,359],[954,363]]),
  street('yangfan-outer', '扬帆路 · 公园侧', 'east', 10, 3,
    [[879,-642],[870,-632],[868,-617],[869,-606],[894,-561],[922,-514],[938,-457],
      [951,-420],[961,-379],[969,-337],[977,-272],[980,-146],[982,38],[984,250],[985,357],[986,369],[982,376],[976,380],[963,381]]),
  street('hongjiang-inner', '鸿江道 · 馆侧', 'south', 11.5, 3,
    [[-410,321],[-350,323],[-239,338],[-157.5,349.1],[-139,353],[-45,363],[90,379],[261,383],[422,379],[605,368],[727,365],[954,363]]),
  street('hongjiang-outer', '鸿江道 · 海侧', 'south', 11.5, 3,
    [[-410,338],[-348,340],[-265,348],[-160,365],[-139,367],[3,387],[135,392],[282,399],[420,396],[604,382],[722,381],[963,381]]),
  street('east-dropoff', '东登录厅 · 馆侧落客带', 'east', 5.2, 1,
    [[964,-87],[958,-74],[958,-10],[963,4]], 'service'),
];

export const metroExits = [
  { number: 4, u: -109, v: -110, size: [10, 18], access: [-122,-100], direction: '展馆西登录厅' },
  { number: 6, u: -111, v: -161, size: [9, 15], access: [-122,-157], direction: '展馆西登录厅' },
  { number: 2, u: -113, v: 52, size: [12, 19], access: [-125,48], direction: '国博会议中心' },
];

export const approachPavements = [
  street('west-sidewalk', '五营山路馆侧人行道', 'west', 5, 0,
    [[-125,-450],[-122,-365],[-122,-176],[-122,-100],[-123,-46],[-124,45],[-125,173],[-125,263],[-125,329]], 'walk'),
  street('west-apron', '西登录厅接面', 'west', 13.8, 0,
    [[-123,-45],expoInterfaces.west], 'seam'),
  street('metro-four', '地铁 4 号口到人行道', 'west', 3.5, 0,
    [[-115,-100],metroExits[0].access], 'walk'),
  street('metro-six', '地铁 6 号口到人行道', 'west', 3.5, 0,
    [[-116,-157],metroExits[1].access], 'walk'),
  street('metro-two', '地铁 2 号口到会议中心外侧', 'west', 3.9, 0,
    [[-123,48],[-123,77],[-124,122],[-109,125],[-91,126]], 'walk'),
  street('west-crossing', '展辉路口人行过街', 'west', 4.2, 0,
    [[-170,-101],[-122,-101]], 'crossing'),
  street('west-to-coast', '西口至鸿江道馆侧', 'west', 5, 0,
    [[-125,325],[-124,333],[-108,338],[-71,342]], 'walk'),
  street('east-sidewalk', '扬帆路馆侧人行道', 'east', 4.8, 0,
    [[914,-451],[921,-430],[932,-398],[945,-346],[950,-325],[951,-161],[952,-87],[952,-45],
      [952,70],[952,192],[953,296],[953,329],[950,342],[935,348]], 'walk'),
  street('east-apron', '东登录厅接面', 'east', 11.8, 0,
    [[952,-45],expoInterfaces.east], 'seam'),
  street('north-sidewalk', '北侧前场外缘便道', 'north', 4.5, 0,
    [[-125,-450],[108,-452],[367,-453],[584,-454],[764,-453],[914,-451]], 'walk'),
  street('north-apron', '5号馆北侧接面', 'north', 10, 0,
    [[585,-454],expoInterfaces.north], 'seam'),
  street('hongjiang-sidewalk', '鸿江道馆侧慢行道', 'south', 5.2, 0,
    [[-71,342],[85,360],[261,365],[420,362],[604,351],[731,349],[935,348]], 'walk'),
  street('coast-lane', '荻花洲岸侧慢行道', 'south', 6.1, 0,
    [[-410,383],[-270,394],[-152,404],[0,416],[92,421],[181,427],[266,429],
      [450,426],[646,421],[850,417],[953,415],[1000,411],[1009,395],[1009,351]], 'cycle'),
  street('shore-stair-west', '荻花洲天桥西梯至鸿江道人行道', 'south', 4.2, 0,
    [[679,330],[679,350]], 'walk'),
  street('shore-stair-east', '荻花洲天桥东梯至鸿江道人行道', 'south', 4.7, 0,
    [[838,333],[838,349]], 'walk'),
  street('shore-stair-bay', '荻花洲天桥岸梯至滨海慢行道', 'south', 4.3, 0,
    [[661,417],[661,421]], 'walk'),
  street('shore-stair-auxiliary', '东南辅桥馆侧落地接线', 'south', 4.4, 0,
    [[922,330],[922,348]], 'walk'),
];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const blend = (a,b,t) => a+(b-a)*t;

export const approachShoreline = [
  [-510,405],[-415,424],[-277,434],[-174,444],[-86,446],[102,448],
  [165,452],[196,463],[242,467],[355,466],[470,463],[565,461],
  [675,456],[765,450],[879,450],[966,445],[1001,440],[1021,426],
  [1028,400],[1029,329],[1034,277],[1034,158],[1032,88],[1042,65],
  [1085,60],[1122,46],[1152,28],[1168,3],[1171,-26],[1161,-48],
];

const southShore = approachShoreline.slice(0, 18);
const eastShore = approachShoreline.slice(17).toReversed().map(([u,v]) => [v,u]);
function profile(rows, key) {
  for (let i=1;i<rows.length;i++) {
    const [a,y]=rows[i-1],[b,z]=rows[i];
    if (key <= b) return blend(y,z,clamp((key-a)/(b-a),0,1));
  }
  return rows.at(-1)[1];
}

function shoreWeightUV(u,v) {
  const locality = smooth(-545,-414,u) * (1-smooth(1175,1230,u)) * (1-smooth(510,570,v));
  const baySide = smooth(310,405,v);
  const pierSide = smooth(998,1025,u)*smooth(-55,18,v);
  return locality * Math.max(baySide,pierSide);
}

export const xianganApproachTerrain = {
  bounds: [7450,-9600,9500,-7400],
  step: 10,
  name: '翔安国博 · 局部场地与荻花洲岸',
  nativeCoast(x,z) {
    return shoreWeightUV(...approachUV(x,z));
  },
  grade(x,z,original) {
    const [u,v] = approachUV(x,z);
    const workLimit = smooth(-475,-325,u)*(1-smooth(1002,1060,u))*smooth(-800,-672,v)*(1-smooth(405,468,v));
    const northRise = 1-smooth(-665,-405,v);
    const platform = expoGround + northRise * blend(8.6,2,smooth(-125,925,u));
    const formed = blend(original,platform,workLimit);
    const coastWeight = shoreWeightUV(u,v);
    if (!coastWeight) return formed;
    const south = profile(southShore,u)-v;
    const east = profile(eastShore,v)-u;
    const depth = Math.min(south,east);
    const bank = depth < 0 ? Math.max(-3.2,.12+depth*.20) : Math.min(expoGround,.12+depth*.19);
    return blend(formed,bank,coastWeight);
  },
};

export const approachSurface = (geo,x,z) => geo.roadTerrainAt(x,z)+.10;
