// This function runs only in the user-activated tab. It has no closure.
export function sourceVideo(id,command,value){
  if(new URL(location.href).searchParams.get("v")!==id || location.pathname!=="/watch") return {changed:true};
  const video=document.querySelector("video.html5-main-video") || document.querySelector("video");
  if(!video || !video.videoWidth) return {wait:true};
  const ad=!!video.closest(".ad-showing,.ad-interrupting");
  if(ad) return {ad:true};
  if(command==="pause" || command==="inspect") video.__howdRestore?.();
  if(command==="pause"){video.pause();return {paused:true};}
  if(command==="inspect"){
    video.pause();
    video.currentTime=value;
    return {paused:true};
  }
  if(video.seeking || video.readyState<2) return {wait:true};
  if(command==="progress" && (video.currentTime>=value || video.currentTime>=video.duration-.05)){
    video.pause();
    video.__howdRestore?.();
    return {ended:video.paused};
  }
  if(command==="restoreSpeed"){
    video.playbackRate=value;
    return {rate:video.playbackRate};
  }
  if(command==="resume"){
    return video.play().then(()=>({started:true}),error=>({blocked:true,reason:error.name}));
  }
  if(command==="frame"){
    const bounds=video.getBoundingClientRect();
    if(bounds.top<0 || bounds.left<0 || bounds.right>innerWidth || bounds.bottom>innerHeight){
      // Recheck geometry after resetting page scroll before moving nested containers.
      if(bounds.top< -1 && window.scrollY>0) window.scrollTo({top:0,behavior:"instant"});
      const current=video.getBoundingClientRect();
      if(current.top< -1 || current.left< -1 || current.bottom>innerHeight+1 || current.right>innerWidth+1){
        video.scrollIntoView({behavior:"instant",block:"center",inline:"center"});
      }
    }
  }
  const r=video.getBoundingClientRect();
  const scale=Math.min(r.width/video.videoWidth,r.height/video.videoHeight);
  const w=video.videoWidth*scale,h=video.videoHeight*scale;
  const x=r.left+(r.width-w)/2,y=r.top+(r.height-h)/2;
  const rect=[x/innerWidth,y/innerHeight,w/innerWidth,h/innerHeight];
  return {rect,rate:video.playbackRate,time:video.currentTime,duration:video.duration,paused:video.paused,
    hidden:w<80 || h<40 || x< -1 || y< -1 || x+w>innerWidth+1 || y+h>innerHeight+1};
}

export async function capture(tabId){
  const id=await chrome.tabCapture.getMediaStreamId({targetTabId:tabId});
  return navigator.mediaDevices.getUserMedia({audio:false,video:{mandatory:{
    chromeMediaSource:"tab", chromeMediaSourceId:id
  }}});
}

// Injected in Chrome's isolated world. This function must be self-contained.
export function presentLesson(id,options){
  const video=document.querySelector("video.html5-main-video") || document.querySelector("video");
  const samePage=()=>location.pathname==="/watch" && new URL(location.href).searchParams.get("v")===id;
  const interrupted=()=>!video.isConnected || !samePage() || video.closest(".ad-showing,.ad-interrupting");
  if(!video || interrupted() || !video.videoWidth) return {ready:false};
  video.__howdRestore?.();
  const {zoom,box,rate,cues,end}=options;
  const bounds=video.getBoundingClientRect();
  const originalRate=video.playbackRate;
  const saved=new Map();
  const set=(name,v)=>{
    saved.set(name,[video.style.getPropertyValue(name),video.style.getPropertyPriority(name)]);
    video.style.setProperty(name,v,"important");
  };
  let caption,watch,xOrigin=0,yOrigin=0;
  function restore(){
    if(video.__howdRestore!==restore) return;
    clearInterval(watch);
    delete video.__howdRestore;
    video.removeEventListener("pause",restore);
    video.removeEventListener("emptied",restore);
    window.removeEventListener("pagehide",restore);
    window.removeEventListener("resize",restore);
    caption?.remove();
    for(const [name,[v,priority]] of saved) video.style.setProperty(name,v,priority);
    if(rate && video.playbackRate===rate) video.playbackRate=originalRate;
  }
  video.__howdRestore=restore;
  try{
    if(rate) video.playbackRate=rate;
    if(zoom>1 && box){
      // Clip the enlarged element back to the original player footprint.
      const scale=Math.min(bounds.width/video.videoWidth,bounds.height/video.videoHeight);
      const width=scale*video.videoWidth,height=scale*video.videoHeight;
      const origin=(fraction,size,outer)=>{
        const point=(fraction-.5)*size/outer+.5;
        return Math.max(0,Math.min(1,(zoom*point-.5)/(zoom-1)));
      };
      const x=origin(box[0]+box[2]/2,width,bounds.width);
      const y=origin(box[1]+box[3]/2,height,bounds.height);
      xOrigin=x; yOrigin=y;
      const inset=n=>n*(1-1/zoom)*100+"%";
      set("transform-origin",x*100+"% "+y*100+"%");
      set("scale",String(zoom));
      set("clip-path","inset("+[y,1-x,1-y,x].map(inset).join(" ")+")");
    }
    if(cues.length){
      caption=document.createElement("div");
      caption.dataset.howdCaption="true";
      caption.style.cssText="position:fixed;z-index:2147483647;pointer-events:none;background:#171a1fee;color:#f2f4f7;font:600 17px/1.35 'IBM Plex Sans',system-ui;padding:8px 14px;border-radius:10px;overflow-wrap:anywhere;text-align:center;box-sizing:border-box;";
      (document.fullscreenElement || document.body).append(caption);
    }
    function tick(){
      if(interrupted()){restore();return;}
      if(video.currentTime>=end){video.pause();restore();return;}
      if(!caption) return;
      const cue=cues.find(c=>c.start<=video.currentTime && video.currentTime<c.end);
      caption.style.display=cue?"block":"none";
      if(!cue) return;
      const r=video.getBoundingClientRect();
      const left=r.left+video.clientWidth*(zoom-1)*xOrigin;
      const top=r.top+video.clientHeight*(zoom-1)*yOrigin;
      caption.style.left=(left+bounds.width*.08)+"px";
      caption.style.width=bounds.width*.84+"px";
      caption.style.top=(top+(box && box[1]+box[3]/2>.6 ? bounds.height*.08 : bounds.height*.78))+"px";
      caption.style.transform=box && box[1]+box[3]/2>.6 ? "none" : "translateY(-100%)";
      const text="AI · "+cue.text;
      if(caption.textContent!==text) caption.textContent=text;
    }
    video.addEventListener("pause",restore);
    video.addEventListener("emptied",restore);
    window.addEventListener("pagehide",restore);
    window.addEventListener("resize",restore);
    watch=setInterval(tick,80);
    tick();
    return {ready:true};
  }catch{
    restore();
    return {ready:false};
  }
}
