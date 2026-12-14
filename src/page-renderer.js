// A frozen history entry and a lost graphics context can overlap in either
// order. Rebuild once both are live. Neither changes the flight or camera.
export function pageRenderer(canvas,context,{release,restore}){
  let suspended=false,disposed=false;
  Object.assign(context,{cached:false,freezes:0,resumes:0});
  function suspend(){
    if(disposed || suspended)return;
    suspended=true;
    context.released=release();
  }
  function resume(){
    if(disposed || !suspended || context.cached || context.lost)return;
    suspended=false;
    restore();
  }
  function lost(event){
    event.preventDefault();
    if(context.lost)return;
    context.lost=true;
    context.losses++;
    suspend();
  }
  function restored(){
    if(!context.lost)return;
    context.lost=false;
    context.restores++;
    resume();
  }
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  return {
    freeze(){
      if(disposed || context.cached)return;
      context.cached=true;
      context.freezes++;
      suspend();
    },
    thaw(){
      if(disposed || !context.cached)return;
      context.cached=false;
      context.resumes++;
      resume();
    },
    dispose(){
      if(disposed)return;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      suspend();
      disposed=true;
    }
  };
}
