import layout from './jimei-civic-square-layout.json' with { type: 'json' };
import { civicSquarePoint } from './jimei-civic-square-ground.js';

function eyePosition([u, v, y]) {
  const [x, z] = civicSquarePoint(u, v);
  return { x, z, y };
}

export const jimeiCivicSquareViews = layout.views.map(({ uv, lookUv, eye, portraitEye, ...view }, i) => {
  const [x, z] = civicSquarePoint(...uv);
  const [lookX, lookZ] = civicSquarePoint(...(lookUv ?? uv));
  return {
    ...view, x, z, groundRelative: true,
    lookAt: { x: lookX, z: lookZ },
    chartName: view.chartName ?? ['集美市民广场', '广场入口', '下广场', '市民中心界面'][i],
    chartOffset: i === 1 ? [-69, -11] : [10, i === 2 ? 11 : -11],
    view: eyePosition(eye), portraitView: eyePosition(portraitEye), portraitFovBoost: 15,
  };
});
