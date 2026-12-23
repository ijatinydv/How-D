// A scan owns the player's timeline only until it returns or is cancelled.
export async function scanEarlier({cutoff,source,signal,index,pixels,progress,reopen,
  delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now}){
  const read=async(...args)=>{
    signal.throwIfAborted();
    const state=await source(...args);
    signal.throwIfAborted();
    return state;
  };
  const seek=await read("inspect",0);
  if(!seek.paused) return "Wait for the main video, then retry.";
  let last=-1,moved=now(),opened=false,started=false;
  while(true){
    await delay(started ? 180 : 250);
    const state=await read("frame");
    if(state.ad) return "An ad interrupted playback.";
    if(state.hidden) return "Fit the whole player in the tab.";
    if(now()-moved>20000) return "Playback stalled.";
    if(!started && !opened && now()-moved>4500 && reopen){
      opened=true;
      await reopen();
      signal.throwIfAborted();
      continue;
    }
    if(state.wait){index.gap();continue;}
    const t=state.time;
    if(!started){
      if(t>1) continue;
      started=true;
      if(state.paused){
        const result=await read("resume");
        if(!result.started) return "Press Play once in the source tab and retry.";
      }
    }
    if(last>=0 && (t<last-.1 || t-last>4)) return "The playhead moved outside the scan.";
    if(t>=cutoff) return "";
    if(state.paused && last>=0) return "Playback paused.";
    if(t<=last) continue;
    const frame=pixels(state.rect);
    if(frame) index.add(t,frame);
    else index.gap();
    progress(t);
    last=t;
    moved=now();
    if(index.samples>=7200) return "Reached the scan limit.";
  }
}
