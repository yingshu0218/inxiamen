import {drawLandmarkPart, landmarkTier} from './landmark-detail.js';
import {localFrame, rect, up} from './landmark-forms.js';
import {litSurface as mat, prism} from './scenery-mesh.js';

// Last cross-sections of the two separate street packets. The old rail line
// to the west has its own portal, grade and clear width.
export const roadMouths = [
  {end:[-4075,3509], delta:[30,-35]},
  {end:[-4087,3500], delta:[19,-22]},
];

function bore(batch,geo,{end,delta},lamps,obstacles) {
  const xy=localFrame(end,Math.atan2(delta[1],delta[0])), tier=landmarkTier(batch);
  const floor=geo.roadTerrainAt(...end)+.39;
  const at=(s,v,h)=>up(xy(s,v),floor+h);
  const face=(points,c,kind=0)=>batch.face(points.map(p=>at(...p)),c,kind);
  const section=(s,a,b,c,d,color,kind)=>face([[s,...a],[s,...b],[s,...c],[s,...d]],color,kind);
  const strip=(s,t,a,b,color,kind)=>face([[s,...a],[t,...a],[t,...b],[s,...b]],color,kind);
  const lining=[[0,1.6,'#655f55'],[1.6,3.4,'#383938'],[3.4,6.8,'#232728']];
  const stone=mat.graniteFacing;
  const spring=3.82, cap=7.66, half=4.46;
  const arc=(t,p=0)=>[(half+p)*Math.cos(t),spring+(2.89+p)*Math.sin(t)];
  const cuts=tier===2?28:14;
  const pitch=Math.PI/cuts;
  for(let i=0;i<cuts;i++) {
    const a=arc(i*pitch), b=arc((i+1)*pitch);
    const c=arc(i*pitch,.55), d=arc((i+1)*pitch,.55);
    strip(-.59,0,a,b,'#898679');
    section(-.59,a,b,d,c,i%3?'#d2cabb':'#c2bdaf',stone);
    strip(-.59,0,d,c,'#a9a394');
    section(0,c,d,[d[0],cap],[c[0],cap],'#99988a',stone);
    for(const [s,t,color] of lining) strip(s,t,a,b,color);
    face([[6.8,...a],[6.8,...b],[6.8,0,spring]],'#16191a');
  }
  section(6.8,[-half,-.6],[half,-.6],[half,spring],[-half,spring],'#16191a');
  for(const sign of [-1,1]) {
    const u=sign*half, v=sign*(half+.55), w=sign*6.47;
    for(const [s,t,color] of lining) strip(s,t,[u,-.82],[u,spring],color);
    strip(-.59,0,[u,-.82],[u,spring],'#8a8a80');
    strip(-.59,0,[v,-.82],[v,spring],'#99998f');
    section(-.59,[u,-.82],[v,-.82],[v,spring],[u,spring],'#cdc5b6',stone);
    section(0,[v,-1.5],[w,-1.5],[w,cap],[v,cap],'#939282',stone);
    strip(0,9,[w,-1.5],[w,cap],'#858678',stone);
    // Battered retaining walls follow the last bend outside the white edge lines.
    for(let i=0;i<6;i++) {
      const wall=(j,out,h)=>{
        const s=-3.15*j, cross=sign*(5.15+.24*j+out);
        const bottom=geo.roadTerrainAt(...xy(s,cross))-floor;
        return [s,cross,bottom+(h?5.65-.76*j:-.96)];
      };
      for(const out of [0,.79]) face([wall(i,out,0),wall(i+1,out,0),wall(i+1,out,1),wall(i,out,1)],'#999586',stone);
      face([wall(i,0,1),wall(i+1,0,1),wall(i+1,.79,1),wall(i,.79,1)],'#d2cabc');
      if(i===5)face([wall(6,0,0),wall(6,.79,0),wall(6,.79,1),wall(6,0,1)],'#aba693');
    }
    if(tier) {
      // Vertical clearance boards and inset shoulder reflectors.
      for(let i=0;i<8;i++){
        const v0=sign*4.56,v1=sign*4.94,h=.39*i+.21;
        section(-.612,[v0,h],[v1,h+.2],[v1,h+.59],[v0,h+.39],i%2?'#3f4443':'#ecc452');
      }
      for(const s of [.5,2.9,5.3]){
        strip(s,s+.86,[u*.987,3.18],[u*.987,3.32],'#ffe5b6',mat.canopyLight);
      }
    }
    const [x,z]=xy(.86,u*.94);
    lamps?.add(x,floor+3.27,z,'#ffcf92',.71);
  }

  // Continue the actual sloping deck into shadow, without drawing a surface
  // through the hillside. Keep the surveyed end section untouched.
  const road=(s,v,offset=0)=>{
    const p=xy(s,v);
    return up(p,geo.roadTerrainAt(...p)+.42+offset);
  };
  for(let i=0;i<7;i++){
    const t=i+1;
    for(const v of [-4.46,0]){
      batch.top([road(i,v),road(t,v),road(t,v+half),road(i,v+half)],i<2?'#47494a':i<4?'#353738':'#222526');
    }
    if(tier)for(const v of [-3.51,0,3.51]){
      if(!v && (i<1||i>3)) continue;
      batch.top([road(i,v,.031),road(t,v,.031),road(t,v+.12,.031),road(i,v+.12,.031)],i<2?'#aba999':'#67665b');
    }
  }
  strip(0,9,[-6.47,cap],[6.47,cap],'#79805c');
  // The rock cover returns to the sampled slope behind the collar.
  for(const v of [-6.47,0]){
    const back=u=>up(xy(23,u),geo.roadTerrainAt(...xy(23,u))-.24);
    batch.top([at(9,v,cap),back(v),back(v+6.47),at(9,v+6.47,cap)],'#718555');
    const edge=v||6.47;
    batch.face([at(9,edge,-1),at(9,edge,cap),back(edge),at(23,edge,-1)],'#777961');
  }
  prism(batch,rect(xy,0,0,1.17,13.31),floor+cap-.07,floor+cap+.31,'#aaa796','#c0baaa');
  obstacles?.add(rect(xy,4.24,0,9.7,12.94),floor+cap+.31);
}

export function buildXiagangPortals(batch,geo,lamps,obstacles) {
  drawLandmarkPart(batch,'分幅公路洞口',(part,first)=>{
    for(const mouth of roadMouths) bore(part,geo,mouth,first?lamps:null,first?obstacles:null);
  },1.45);
}
