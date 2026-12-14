import { expoPoint, expoInterfaces } from '../layout.js';

const parent = 'xiangan-international-expo';

function point(u,v,y) {
  const [x,z] = expoPoint(u,v);
  return {x,z,y};
}

function approachView(id,name,kind,target,eye,portrait,aliases) {
  const {x,z,y:focusHeight}=point(...target);
  return {id,parent,name,kind,x,z,focusHeight,groundRelative:true,view:point(...eye),
    portraitView:point(...portrait),portraitFovBoost:16,fov:58,aliases};
}

export const xianganApproachViews = [
  approachView('xiang-expo-metro','国际博览中心站 · 4／6 号口',
    '沿五营山路东侧到西登录厅，2 号口南向通国博会议中心',
    [-111,-93,2.4],[-175,-150,28],[-180,-186,53],
    ['国际博览中心站','国博地铁','翔安国博交通','五营山路']),
  approachView('xiang-expo-east-approach','翔安国博 · 扬帆路东登录厅',
    '沿鸿江道转扬帆路，经馆侧步道到东登录厅',
    [...expoInterfaces.east,1.8],[1021,34,32],[1043,54,55],
    ['厦门国际博览中心东门','翔安国博东门','扬帆路','鸿江道']),
  approachView('xiang-expo-shore-crossing','翔安国博 · 荻花洲天桥',
    '从海侧看 V 形过街桥与东南辅桥',
    [831,369,4.2],[895,548,86],[926,638,135],
    ['荻花洲','荻花洲天桥','鸿江道过街天桥']),
];
