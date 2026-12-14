// Adapt only after sustained pressure or headroom. Sample wall time, never
// the capped physics step. The game loop resets its clock after a hidden tab.
export function resolutionBudget(maximum) {
  const minimum = Math.min(maximum,.85);
  let debt=0, headroom=0, cooldown=0, severe=0, drops=0, rises=0;
  // Time per presented frame captures missed vsync on e.g. 60/120 Hz panels.
  // Limit each contribution so that an isolated shader compile or tab switch
  // cannot cause a sequence of soft drops.
  let span=0, frames=0, meanMs=0, hold=0, softDrops=0;
  function reset() { debt=headroom=cooldown=severe=span=frames=0; }
  function sample(raw,ratio) {
    if (!(raw>0 && Number.isFinite(raw))) return ratio;
    const elapsed=Math.min(raw,.6);
    cooldown=Math.max(0,cooldown-elapsed);
    hold=Math.max(0,hold-elapsed);
    span+=Math.min(.05,raw);frames++;
    let pressured=false;
    if(span>=1.05){
      meanMs=span*1000/frames;
      pressured=meanMs>22 && frames>=20;
      span=frames=0;
    }
    severe=raw>.10 ? severe+1 : 0;
    debt=Math.max(0,debt+(raw>.038?elapsed:-elapsed*.65));
    headroom=raw<.0208 ? headroom+elapsed : Math.max(0,headroom-elapsed*3);
    // A single costly upload must not penalize the next scene. Sustained
    // stalls are real even when the physics delta has already been capped.
    if(cooldown>0 && severe<4)return ratio;
    if((debt>=3 || severe>=4) && ratio>minimum){
      const step=severe>=4 ? .78 : .86;
      reset(); cooldown=3; drops++;
      return Math.max(minimum,ratio*step);
    }
    // Spend only the supersampling margin on sustained moderate load.
    // Severe stalls can still reach the original 0.85 floor on any panel.
    if(pressured && ratio>1){
      reset(); cooldown=.9; drops++; softDrops++; hold=9;
      // Avoid reallocating the canvas and HDR targets for a tiny last
      // oversampling step. The moderate path still stops at native pixels.
      const target=ratio*(meanMs>=26 ? .87 : .91);
      return target<1.045 ? 1 : target;
    }
    if(headroom>=6 && hold===0 && ratio<maximum){
      reset(); cooldown=5; rises++;
      return Math.min(maximum,ratio*1.07);
    }
    return ratio;
  }
  return {sample,reset(){reset();drops=rises=softDrops=meanMs=hold=0;},read:()=>({debt,headroom,cooldown,severe,drops,rises,softDrops,meanMs,hold})};
}

export function frameSamples() {
  const samples=new Float32Array(600);
  let count=0;
  return {
    add(dt){samples[count++%samples.length]=dt*1000;},
    reset(){count=0;},
    read(){
      const ms=samples.slice(0,Math.min(count,samples.length)).sort();
      const elapsed=ms.reduce((a,b)=>a+b,0);
      return {n:ms.length,fps:elapsed?ms.length*1000/elapsed:0,p95:ms[Math.ceil(ms.length*.95)-1],
        over100:ms.filter(x=>x>100).length,max:ms.at(-1),heap:performance.memory?.usedJSHeapSize};
    },
  };
}

// CPU timings only. The remainder includes browser scheduling, GPU back
// pressure, asynchronous builders and other page work between callbacks.
export function phaseSamples(){
  const fields=['atmosphere','traffic','stream','lights','submit','between'];
  const trafficNames=['air','signs','water','commute','road','emergency','walk','rail','follow'];
  const slots=Object.fromEntries([...fields,...trafficNames].map(k=>[k,new Float32Array(600)]));
  let count=0,last=0,part=0,previousEnd=0,start=0,longest=null,draw=null;
  function trafficParts(){
    return Object.fromEntries(trafficNames.map(k=>[k,slots[k][count%600]]));
  }
  // The longest render and the longest rAF gap need not be the same frame.
  // Keep the preceding draw and separate callback delay from canvas resize.
  const events=[];
  let entered=0,stamp=0,delta=0,stampDelta=0,ratio=0,target=0,resized=0;
  function reset(){
    count=previousEnd=entered=0;longest=draw=null;
    events.length=0;
  }
  return {
    reset,
    frame(now,interval,from,to,entry=performance.now(),raw=interval){
      entered=entry;stamp=now;delta=interval*1000;stampDelta=raw*1000;
      ratio=from;target=to;resized=0;
    },
    resized(){resized=performance.now()-entered;},
    begin(){
      last=start=performance.now();
      slots.between[count%600]=previousEnd?start-previousEnd:0;
    },
    trafficPart(name){
      const now=performance.now();
      slots[name][count%600]=now-part;part=now;
    },
    mark(name){
      const now=performance.now();
      if(name==='atmosphere')part=now;
      slots[name][count%600]=now-last;last=now;
    },
    end(renderer){
      const gap=slots.between[count%600];
      if(entered && (delta>100 || stampDelta>100 || entered-stamp>100 || gap>100 || target!==ratio || last-start>100)){
        if(events.length===24)events.shift();
        events.push({frame:count,stamp,delta,stampDelta,trafficParts:trafficParts(),from:ratio,to:target,resize:resized,
          callbackLag:entered-stamp,afterDraw:previousEnd?entered-previousEnd:0,
          beforeRender:start-entered-resized,between:gap,previous:draw,
          duration:last-start,submit:slots.submit[count%600],triangles:renderer.info.render.triangles});
      }
      entered=0;
      previousEnd=last;
      draw={duration:last-start,submit:slots.submit[count%600],calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
      if(!longest||last-start>longest.duration)longest={duration:last-start,...draw,trafficParts:trafficParts(),
        ...Object.fromEntries(fields.map(k=>[k,slots[k][count%600]]))};
      count++;
    },
    read(){
      const n=Math.min(count,600);
      const p95={},max={};
      for(const field of [...fields,...trafficNames]){
        const sorted=slots[field].slice(0,n).sort();
        p95[field]=sorted[Math.ceil(n*.95)-1];max[field]=sorted.at(-1);
      }
      return {n,p95,max,longest,draw,events:events.slice()};
    }
  };
}
