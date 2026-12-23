// This function runs only in the user-activated tab. It has no closure.
export function sourceVideo(id,command,value){
  if(new URL(location.href).searchParams.get("v")!==id || location.pathname!=="/watch") return {changed:true};
  const video=document.querySelector("video.html5-main-video") || document.querySelector("video");
  if(!video || !video.videoWidth) return {wait:true};
  const ad=!!video.closest(".ad-showing,.ad-interrupting");
  if(ad) return {ad:true};
  if(command==="pause"){video.pause();return {paused:true};}
  if(command==="inspect"){
    video.pause();
    video.currentTime=value;
    return {paused:true};
  }
  if(video.seeking || video.readyState<2) return {wait:true};
  if(command==="progress" && (video.currentTime>=value || video.currentTime>=video.duration-.05)){
    video.pause();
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
      video.scrollIntoView({behavior:"instant",block:"center",inline:"center"});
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
