function overview(id, name, x, z, focusHeight, eye, portrait, fov = 53) {
  const [ex, ey, ez] = eye;
  const [px, py, pz] = portrait;
  return { id, name, x, z, focusHeight, fov, viewOnly: true, entryLight: 'afternoon',
    view: { x: ex, y: ey, z: ez }, portraitView: { x: px, y: py, z: pz }, portraitFovBoost: 18 };
}

const pianoMuseumAliases=['鼓浪屿钢琴博物馆','钢琴博物馆','菽庄钢琴博物馆'];

export const islandCoastViews = [
  {...overview('piano-garden-terrace','鼓浪屿钢琴博物馆 · 二馆西侧台阶',-6103.5,4282,20.8,[-6112,29.3,4263],[-6113,31.8,4261],57),
    aliases:[...pianoMuseumAliases,'钢琴博物馆二馆','菽庄花园 · 钢琴二馆西侧台阶']},
  {...overview('piano-garden-shore','鼓浪屿钢琴博物馆 · 一馆前场与南岸石阶',-6131,4343,4.65,[-6136,28,4322],[-6137,30,4319],57),
    aliases:[...pianoMuseumAliases,'钢琴博物馆一馆','菽庄花园 · 一馆前场与南岸石阶']},
  overview('meihua-beach', '美华沙滩', -6940, 3973, 4, [-7035,111,4158], [-7046,139,4209]),
  overview('gangzaihou-beach', '港仔后海滨浴场', -6417, 4221, 5, [-6417,110,4434], [-6420,146,4503]),
  overview('guanhai-beach', '观海园海滩与大北电报局外岸', -5904, 4362, 4, [-5855,85,4539], [-5855,112,4572]),
  overview('dadeji-beach', '大德记浴场', -5582, 4266, 5, [-5357,101,4320], [-5290,128,4322]),
  overview('gangzaihou-sand-entry', '港仔后 · 延平公园下滩', -6249, 4182, 4, [-6216,14,4151], [-6211,25,4147], 58),
  overview('dadeji-sand-entry', '大德记 · 观海路下滩', -5550, 4137, 4, [-5582,20,4119], [-5586,30,4116], 58),
  overview('meihua-gulangshi', '美华沙滩 · 鼓浪石', -7023, 3954, 5, [-6986,21,4012], [-6978,33,4033], 53),
  overview('yindou-reef', '印斗石', -5545, 4419, 9, [-5463,52,4510], [-5420,67,4560], 46),
  overview('haoyue-entry', '皓月园 · 漳州路入口与园路', -5487, 3985, 14, [-5615,103,4095], [-5640,124,4098]),
  overview('yanping-park', '延平公园', -6220, 4130, 10, [-6264,102,4302], [-6264,122,4340]),
  {...overview('yuyuan-park', '毓园', -5775, 4082, 28, [-5684,89,4149], [-5655,115,4165]),
    aliases:['林巧稚纪念馆','林巧稚纪念园']},
  overview('bishan-park', '笔山公园 · 山脊', -6514, 3312, 39, [-6630,101,3220], [-6650,124,3192]),
  overview('qinyuan-ridge', '琴园 · 英雄山', -6622, 4072, 50, [-6708,104,4233], [-6739,130,4261]),
  overview('yanwei-park', '燕尾山生态公园', -6480, 2794, 18, [-6500,100,2635], [-6520,125,2590]),
];
