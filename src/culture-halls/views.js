import { cultureWorld as at, museumDoor, scienceDoor } from './layout.js';

const entry=(id,name,aliases,[u,v],eye,portrait,offset,kind)=>({
  id,name,aliases,kind,parent:'culture',chartName:name,chartOffset:offset,
  ...at(u,v),focusHeight:4.2,groundRelative:true,view:at(...eye),portraitView:at(...portrait),
  fov:53,portraitFovBoost:16,
});

export const cultureHallViews=[
  entry('xiamen-science-museum','厦门科技馆',['厦门科学技术馆','厦门科技博物馆','科技馆安检区'],
    scienceDoor,[-115,-35,2.9],[-119,-34,3.6],[-66,0],'西侧广场与主入口'),
  {
    ...entry('xiamen-city-museum','厦门市博物馆',['厦门博物馆','厦门市博物馆主馆','厦门市博物馆体育路馆','厦博'],
      museumDoor,[146.5,-66.7,2.45],[187,-66.1,2.8],[9,-4],'体育路主馆 · 东门与石刻水院'),
    lookAt:at(111.4,-70),
    fov:69,
    portraitFovBoost:10,
  },
  { id:'culture-tiyu-street', name:'体育路 · 文化艺术中心南侧入口',parent:'culture',
    aliases:['文化艺术中心南站','五一文化广场','东岳二路'],
    ...at(147,92),focusHeight:3,groundRelative:true,
    view:at(147,203,2.25),portraitView:at(147,203,2.4),fov:59,portraitFovBoost:14 },
];
