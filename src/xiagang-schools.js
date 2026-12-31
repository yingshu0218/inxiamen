import {localFrame, rect, up, ellipse} from './landmark-forms.js';
import {drawLandmarkPart, landmarkTier} from './landmark-detail.js';
import {cylinder, prism} from './scenery-mesh.js';
import {sportsSites} from './sports/campus-reconciled-supplement.js';
import {pitchPaint, oval} from './sports/geometry.js';

const school=id=>sportsSites.find(site=>site.id==='sport-campus-osm-'+id);
const [deck,track,infield]=school(20299075).parts;
const [terrace]=school(20298348).parts;
const white='#e7dfc6', rail='#536461';
const lineAngle=([x,z],[u,v])=>Math.atan2(v-z,u-x);

// Clip each lane to the existing irregular deck, including the skewed
// corners. The half planes also leave a margin for the perimeter fence.
function paint(batch,a,b,y,boundary,margin=.36,width=.11) {
  let t0=0,t1=1;
  const angle=lineAngle(a,b), length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let i=0;i<boundary.length;i++) {
    const [x,z]=boundary[i],[u,v]=boundary[(i+1)%boundary.length];
    const side=([p,q])=>((u-x)*(q-z)-(v-z)*(p-x))/Math.hypot(u-x,v-z)-margin;
    const s=side(a), t=side(b);
    if(s<0 && t<0)return;
    if(s<0)t0=Math.max(t0,s/(s-t));
    if(t<0)t1=Math.min(t1,s/(s-t));
  }
  if((t1-t0)*length<.02)return;
  const xy=localFrame(a,angle);
  batch.top(rect(xy,(t0+t1)*length/2,0,(t1-t0)*length,width).map(p=>up(p,y)),white);
}

function court(batch,xy,u,y,tier) {
  const corners=rect(xy,u,0,16.1,29);
  batch.top(corners.map(p=>up(p,y)),'#617779');
  for(const side of [-1,1]) {
    batch.top(rect(xy,u,side*10.95,5.7,5.82).map(p=>up(p,y+.009)),'#b26556');
  }
  batch.top(ellipse(xy,u,0,1.87,1.87,20).map(p=>up(p,y+.009)),'#b26556');
  if(tier) pitchPaint(batch,{kind:'basketball',corners},y,tier);
  if(tier<2)return;
  for(const sign of [-1,1]) {
    const baseline=sign*13.85;
    prism(batch,rect(xy,u,baseline-sign*.15,.14,1.12),y+3.11,y+3.24,rail,rail);
    const basket=baseline-sign*.966;
    const rim=ellipse(xy,u,basket,.261,.261,14);
    const inner=ellipse(xy,u,basket,.209,.209,14);
    rim.forEach((a,i)=>{
      const j=(i+1)%rim.length;
      batch.top([a,rim[j],inner[j],inner[i]].map(p=>up(p,y+3.075)),'#df643b');
      batch.face([up(a,y+3.028),up(a,y+3.075),up(rim[j],y+3.075),up(rim[j],y+3.028)],'#b24525');
    });
  }
}

// Build stairs from the raised playing surface down to the approach. A gap
// in the railing is measured on the very same edge used by the upper step.
function approach(batch,geo,ring,y,edge,t,count,depth,width,tier,obstacles,perimeter) {
  for(let i=0;i<ring.length;i++) {
    const a=ring[i],b=ring[(i+1)%ring.length],angle=lineAngle(a,b);
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const xy=localFrame(a,angle), centre=length*t;
    if(i===edge) {
      const end=count*depth, landing=geo.roadTerrainAt(...xy(centre,-end))+.17;
      const rise=(y-landing)/count;
      for(let j=0;j<count;j++) {
        const top=y-j*rise;
        const u=-depth*j;
        batch.top(rect(xy,centre,u-depth/2,width,depth).map(p=>up(p,top)),'#d0c5aa');
        const low=top-rise;
        const left=xy(centre-width/2,u-depth),right=xy(centre+width/2,u-depth);
        const foot=p=>up(p,j+1===count ? Math.min(low,geo.roadTerrainAt(...p)-.17) : low);
        batch.face([up(left,top),up(right,top),foot(right),foot(left)],'#928577');
      }
      // Step over the narrow planting strip to meet the hard path.
      const walk=(p)=>up(p,geo.roadTerrainAt(...p)+.202);
      const run=perimeter ? 6 : 5;
      for(let j=0;j<run;j++)batch.top(rect(xy,centre,-end+.08-.82*j,width,.82).map(walk),'#bcae97');
      for(const side of [-1,1]) {
        const x=centre+side*width/2;
        const start=xy(x,0),stop=xy(x,-end);
        batch.face([up(start,y),up(stop,landing),up(stop,landing-.76),up(start,landing-.76)],'#a19b8f');
        if(!tier)continue;
        batch.face([up(start,y+.85),up(stop,landing+.85),up(stop,landing+.95),up(start,y+.95)],rail);
        for(let j=0;j<=count;j+=4) {
          const [x0,z0]=xy(x,-j*depth);
          cylinder(batch,x0,z0,y-j*rise-.12,y-j*rise+.95,.057,.057,rail,5);
        }
      }
      obstacles?.add(rect(xy,centre,-end/2,width,end),y);
    }
    if(!perimeter && (i<4||i>8))continue;
    const spans=i===edge?[[0,centre-width/2],[centre+width/2,length]]:[[0,length]];
    for(const [s,r] of spans) {
      const mid=(s+r)/2;
      prism(batch,rect(xy,mid,.11,r-s,.22),y-.08,y+.34,'#b6aea0','#cfc6ae');
      if(!tier)continue;
      for(const h of [.83,1.36])prism(batch,rect(xy,mid,.12,r-s,.076),y+h,y+h+.07,rail,rail);
      const n=Math.ceil((r-s)/(tier===1?5:2.6));
      for(let j=0;j<n;j++) {
        const [x,z]=xy(s+(r-s)*j/n,.12);
        cylinder(batch,x,z,y+.3,y+1.44,.057,.057,rail,5);
      }
    }
  }
}

export function buildSchoolGrounds(batch,geo,obstacles) {
  drawLandmarkPart(batch,'思明小学 · 两片篮球场与架空跑道',(part,first)=>{
    const tier=landmarkTier(part);
    const xy=localFrame([-4314,3864],.807);
    for(const center of [-16.85,2.9])court(part,xy,center,infield.level+.023,tier);
    if(tier) {
      for(let i=0;i<6;i++) {
        const lane=oval(17,21.86+i*1.05,tier===2?32:18).map(p=>xy(...p));
        lane.forEach((a,j)=>paint(part,a,lane[(j+1)%lane.length],track.level+.024,deck.corners));
      }
      for(let i=0;i<5;i++)
        paint(part,xy(-15+1.8*i,-21.85-i*1.05),xy(-15+1.8*i,-22.9-i*1.05),track.level+.026,deck.corners);
    }
    approach(part,geo,deck.corners,track.level,2,.346,14,.355,4.4,tier,first?obstacles:null,true);
  },1.45);
  drawLandmarkPart(batch,'华侨中学 · 看台步阶与直跑道',(part,first)=>{
    const tier=landmarkTier(part);
    if(tier) {
      for(let j=0;j<5;j++){
        const x=-3894.55-j*1.06;
        paint(part,[x+1.8,3556],[x,3626],terrace.level+.035,terrace.ring.slice(0,5).concat(terrace.ring.slice(7)),.4);
      }
      // Continue the short sprint lanes down the narrow shoulder.
      for(let i=0;i<4;i++)
        paint(part,[-3897.6-i,3626],[-3897.6-i,3642.8],terrace.level+.035,terrace.ring.slice(3,7),.1);
    }
    approach(part,geo,terrace.ring,terrace.level,7,.52,28,.345,4.8,tier,first?obstacles:null,false);
  },1.3);
}
