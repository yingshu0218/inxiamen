import {survey} from './layout.js';
import {easedLine} from './geometry.js';

// The older road trace took short cuts through rocks at the seawall. Follow
// the visible hard path on the landward edge of the Xitou'xia aerial strip.
const xitouCorrection=[
  [1525.5,5446.0],[1558,5444.2],[1608,5428.0],
  [1638,5426.7],[1668,5430.2],[1677.1,5419.1],[1692.0,5398.7],
  [1702.2,5374.3],[1710.9,5356.2],[1723.4,5343.5],[1737.2,5328.8],
  [1750.2,5308.3],[1757.7,5284.4],[1758.1,5274.0],[1743.2,5256.5],[1738.6,5242.7],
];

const xitou=survey.walks.find(w=>w.id===231879645).points;
const west=xitou.findIndex(([x,z])=>x===1511.1&&z===5460.8);
const east=xitou.findIndex(([x])=>x===1738.6);
export const xitouWalk=easedLine([...xitou.slice(0,west+1),...xitouCorrection.slice(0,-1),...xitou.slice(east)],{
  limit:.65,protectedPoints:[[1037.4,5700.7]],
});

export const guanyinWalks=[
  [[7207,-663],[7167,-718],[7136,-815],[7103,-949],[7066,-1004],
    [7054,-1102],[7038,-1190],[7051,-1288],[7042,-1366],[7022,-1432],[7014,-1589]],
  [[7079,-2271],[7070,-2342],[7056,-2454],[7064,-2555],[7075,-2658],
    [7068,-2750],[7061,-2802],[7049.4,-2840],[7040,-2847],[7039,-2921],[7032,-3032],[7028,-3092]],
];

export const fishSeawardFoot=[-693,5762];
export const fishLandwardFoot=[-627,5721];
export const fishApron=[fishSeawardFoot,[-690,5759],[-687.8,5754.7]];
