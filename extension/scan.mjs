// A scan owns the player's timeline only until it returns or is cancelled.
export async function scanEarlier({cutoff,start=0,rate,source,signal,index,pixels,progress,reopen,onAd=()=>{},
  delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now}){
  const read=async(...args)=>{
    signal.throwIfAborted();
    // A buffering play() promise can outlive the popup's Cancel button.
    let cancel,timer;
    const stopped=new Promise((_,reject)=>{
      cancel=()=>reject(signal.reason);
      signal.addEventListener("abort",cancel,{once:true});
      timer=setTimeout(()=>reject(Error("Source timed out")),15000);
    });
    let state;
    try{state=await Promise.race([source(...args),stopped]);}
    finally{
      clearTimeout(timer);
      signal.removeEventListener("abort",cancel);
    }
    signal.throwIfAborted();
    return state;
  };
  const seek=await read("inspect",start);
  if(!seek.paused) return "Wait for the main video, then retry.";
  let adSince=null,checkpoint=start;
  const recoveries=[];
  let last=-1,moved=now(),opened=false,started=false,aligned=false;
  while(true){
    await delay(started ? 180 : 250);
    const state=await read("frame");
    const sampledAt=now();
    if(state.ad){
      if(adSince===null){
        adSince=now();
        index.gap();
        onAd();
      }
      if(now()-adSince>=120000) return "An ad interrupted playback.";
      continue;
    }
    if(adSince!==null){
      moved=now();
      adSince=null;
    }
    if(state.hidden) return "Fit the whole player in the tab.";
    // Reopening loads a whole watch page, including player metadata.
    const stallLimit=opened && !started ? 45000 : 20000;
    if(now()-moved>stallLimit) return "Playback stalled.";
    const stalled=state.wait || (state.time===last && !state.paused);
    // Bound reloads to three per minute of actual source progress and twelve total.
    if(started && stalled && now()-moved>8000 && reopen &&
       recoveries.length<12 && (recoveries.length<3 || last-recoveries.at(-3)>=60)){
      checkpoint=Math.max(start,last-.5);
      recoveries.push(last);
      started=false;
      opened=true;
      aligned=false;
      index.gap();
      await reopen(checkpoint);
      signal.throwIfAborted();
      moved=now();
      continue;
    }
    if(!started && !opened && now()-moved>4500 && reopen){
      opened=true;
      await reopen(start);
      moved=now();
      signal.throwIfAborted();
      continue;
    }
    if(state.wait){index.gap();continue;}
    const t=state.time;
    if(!started){
      if(Math.abs(t-checkpoint)>1){
        // The reloaded player can auto-play while the watch page initializes.
        if(opened && !aligned){
          aligned=true;
          await read("inspect",checkpoint);
        }
        continue;
      }
      if(opened && rate && state.rate!==rate) await read("restoreSpeed",rate);
      started=true;
      moved=now();
      last=-1;
      if(state.paused){
        const result=await read("resume");
        if(!result.started) return "Press Play once in the source tab and retry.";
      }
    }
    // A busy browser may delay the next capture by several seconds.
    // Compare elapsed media time with real elapsed time at the player's rate.
    const expected=(now()-moved)/1000*(state.rate || rate || 1);
    if(last>=0 && t<last && last-t<2){index.gap();continue;}
    if(last>=0 && (t<last || t-last>expected+3)) return "The playhead moved outside the scan.";
    if(t>=cutoff) return "";
    if(state.paused && last>=0) return "Playback paused.";
    if(t<=last) continue;
    const frame=pixels(state.rect,t);
    if(frame) index.add(t,frame);
    else index.gap();
    progress(t);
    last=t;
    // Video keeps playing while pixels are encoded and indexed.
    moved=sampledAt;
    if(index.samples>=7200) return "Reached the scan limit.";
  }
}
