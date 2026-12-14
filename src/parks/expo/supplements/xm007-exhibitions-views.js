import { goldExhibition, wetExhibition } from '../../yuanbo-architecture/exhibition-layout.js';

export const expoViews = [
  {
    id: goldExhibition.id,
    name: '园博苑 · 金贝展厅',
    kind: '从水面看暗红圆顶和成排观鸟窗，展厅维护期间闭馆',
    aliases: ['金贝展厅', '金贝馆', '金贝展览厅', '金贝观鸟厅'],
    x: goldExhibition.point[0],
    z: goldExhibition.point[1],
    focusHeight: 5.3,
    view: { x: -5408, y: 18, z: -11204 },
    portraitView: { x: -5398, y: 23, z: -11202 },
    fov: 47,
    portraitFovBoost: 23,
  },
  {
    id: wetExhibition.id,
    name: '园博苑 · 湿地科普馆',
    kind: '沿圣贤广场滨水园路看双坡屋面和彩绘门廊',
    aliases: ['湿地科普馆', '园博苑湿地科普馆', '厦门园林博览苑湿地科普馆'],
    x: wetExhibition.point[0],
    z: wetExhibition.point[1],
    focusHeight: 7.7,
    view: { x: -6412, y: 24, z: -11826 },
    portraitView: { x: -6416, y: 27, z: -11816 },
    fov: 47,
    portraitFovBoost: 23,
  },
];
