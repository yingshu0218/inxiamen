import {southGate} from './south-gate.js';
const group='厦门市体育中心', district='思明区';
const closure='https://xm.fjsen.com/wap/2021-08/21/content_30816621.htm';
const aerial='2025-03-20';

// The four named venues already use the references in island-survey.json.
// These are the additional campus entries.
export const sportsSites = [
  {id:'sport-city-center-south-courts',name:'厦门市体育中心南侧室外篮球场',district,group,type:'court',
    status:'reuse',existingTour:'sports',
    evidence:{source:'https://www.xmrd.gov.cn/rdlz/rdgb/2023/202403/P020240325695249929082.pdf#page=126',
      imageDate:aerial,note:'湖滨北路侧两片分开的室外篮球区。'}},
  {id:'sport-city-center-skating',name:'厦门市体育中心冰上空间滑冰馆',district,group,type:'hall',
    status:'built',aliases:['厦门体育中心滑冰场','冰上空间','南一门小足球场'],parts:southGate,
    view:{x:-2295.9,z:-799.1,focusHeight:4.5,view:{x:-2253,y:36,z:-773},
      portraitView:{x:-2239,y:54,z:-760},portraitFovBoost:23,
      locationNote:'按 2025-03-20 可见屋面估绘移动气膜馆，现时营业和入场情况待核。'},
    evidence:{source:'https://www.dx51.com/NewsInfo.aspx?Id=15864',imageDate:'2024-11-27',
      aerialDate:aerial,openingDate:'2022-05-22',
      note:'2022-05-22 试营业。招租原拍可见白色气膜与入口。2025 正射可对位同址屋面和西侧三片小球场，气膜拱高与附房高度为估值，未推断 2026 营业状态。'}},
  {id:'sport-city-center-baseball',name:'厦门市体育中心棒球场',district,group,type:'pitch',
    status:'pending',
    evidence:{source:'https://xm.fjsen.com/2025-12/22/content_32101866.htm',
      note:'海豚队开放日原拍在主体育场内，能辨认跑道、棚下看台和北端露天看台。独立常设棒球场的正式名称、确址和使用状态待证。'}},
  {id:'sport-city-center-badminton',name:'厦门市体育中心羽毛球馆',district,group,type:'hall',
    status:'retired',aliases:['厦门市体育中心羽毛球训练馆'],
    evidence:{source:closure,note:'旧馆自 2021-08-20 闭馆。闭馆证据仅覆盖旧场馆运营。现有羽毛球区登记在综合健身馆。'}},
  {id:'sport-city-center-volleyball',name:'厦门市体育中心篮排球馆',district,group,type:'hall',
    status:'retired',aliases:['钢宇体育馆','厦门市体育中心篮排球训练馆'],
    evidence:{source:closure,note:'旧馆自 2021-08-20 闭馆。闭馆证据仅覆盖旧场馆运营。现有室内篮球区登记在综合健身馆。'}},
];
