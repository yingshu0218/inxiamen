import { eastSpecialtyMuseumViews } from './east-specialty.js';
function view(id, name, aliases, kind, focus, eye) {
  const [x,z,focusHeight] = focus;
  const [ex,y,ez] = eye;
  return { id,name,aliases,kind,x,z,focusHeight,groundRelative:true,fov:53,portraitFovBoost:31,
    view:{x:ex,y,z:ez},portraitView:{x:x+1.35*(ex-x),y:y*1.25,z:z+1.35*(ez-z)} };
}

export const islandMuseumViews = [
  ...eastSpecialtyMuseumViews,
  view('overseas-chinese-museum','华侨博物院',['厦门华侨博物院','华侨博物馆'],'从院前花园看石砌正面、三重檐和后部展翼',[-4046,3909,12],[-4125,48,3841]),
  view('sez-museum','厦门经济特区纪念馆',['原厦门经济特区管委会办公楼','厦门市经济特区纪念馆'],'从华昌路西侧看低入口、老办公楼和兴隆路',[-3303,-3520,9],[-3395,32,-3487]),
  view('olympic-museum','厦门奥林匹克博物馆',['奥林匹克博物馆'],'从吕岭路一侧看金色穹顶和方形退台',[6464,-64,10],[6545,43,-28]),
  {
    ...view('chen-gong-ci','陈化成纪念馆（陈公祠）',['陈化成祠','陈公祠'],
      '从公园西路临祠路段上空看前厅、天井与正堂',[-4311,2174,2.4],[-4301,28,2181]),
    lookAt: {x:-4313.3,z:2174.8},
    portraitView: {x:-4301,y:39,z:2181},
    fov: 50, portraitFovBoost: 20,
  },
  view('chen-shengyuan','陈胜元故居（振威第）',['振威第'],'殿前六路的迁建宅院',[-2284,-5853,3],[-2256,24,-5877]),
  view('siming-prison-memorial','厦门破狱斗争旧址',['思明破狱斗争陈列馆','厦门破狱斗争陈列馆'],'从思明南路看旧址院落和坡顶',[-4326,3636,3],[-4347,38,3714]),
  view('sea-dike-museum','厦门海堤纪念馆',['厦门海堤建设纪念馆'],'从海堤纪念公园中心广场看弧形展馆和条石檐口',[-2096,-8067,3],[-2142,25,-8093]),
  view('bridge-museum','厦门桥梁博物馆',['海沧大桥桥梁博物馆'],'从牛头山一侧看大桥东锚碇馆舍',[-5181,-1862,23],[-5125,43,-1784]),
  view('weather-science-museum','厦门市青少年天文气象馆',['天文气象馆','厦门市青少年天文科技馆'],'从塔南侧看气象科普馆裙楼与雷达塔',[-4592,-516,6],[-4530,28,-449]),
  view('lingyun-jade-museum','厦门凌云玉石博物馆',['凌云玉石博物馆'],'从护安路侧看总部楼和南北两翼间的开敞区',[2609,-5799,13],[2675,54,-5732]),
  view('tio-whale-gallery','海洋三所鲸豚展馆 · 大学路院址',['自然资源部第三海洋研究所鲸豚展馆','鲸豚展馆'],'大学路178号院区北门，馆内展室未单独配准',[-3654,4805,4],[-3597,26,4768]),
  view('wuyuan-eye-science','眼健康科普馆 · 五缘院区',['厦门眼科中心眼健康科普馆','五缘眼健康科普馆'],'五通西路989号院区东侧，展室所在楼层待核',[6228,-2906,8],[6296,36,-2867]),
];
