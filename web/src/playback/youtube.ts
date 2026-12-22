import type {Clip} from "../search/playlist";

interface Range {videoId:string; startSeconds:number; endSeconds:number}
interface Controls {
  cueVideoById(range:Range):void;
  loadVideoById(range:Range):void;
  getDuration():number;
  getCurrentTime():number;
  playVideo():void;
  pauseVideo():void;
}
export type Status = "loading"|"ready"|"playing"|"paused"|"blocked"|"finished"|"error";

export function sequence(api:Controls, videoId:string, durationMs:number, clips:Clip[], update:(s:Status)=>void) {
  let index = 0;
  let closed = false;
  let earlyTicks = 0;
  let status:Status = "loading";
  let timer:ReturnType<typeof setInterval>;
  let timeout:ReturnType<typeof setTimeout>;

  function change(next:Status) {
    clearInterval(timer);
    clearTimeout(timeout);
    status = next;
    update(next);
    if(next==="loading") timeout = setTimeout(error,12000);
  }
  function error(){
    if(closed) return;
    closed = true;
    api.pauseVideo();
    change("error");
  }
  function range(){
    const {startMs,endMs} = clips[index];
    return {videoId,startSeconds:startMs/1000,endSeconds:endMs/1000};
  }
  function advance(){
    if(closed || status!=="playing") return;
    if(index+1===clips.length){
      change("finished");
      api.pauseVideo();
    }else{
      index++;
      change("loading");
      api.loadVideoById(range());
    }
  }
  function tick(){
    const duration = api.getDuration();
    if(duration>0 && Math.abs(duration*1000-durationMs)>1000) return error();
    const time = api.getCurrentTime();
    // Allow the iframe clock to settle after a keyframe seek.
    earlyTicks = time < range().startSeconds-1 ? earlyTicks+1 : 0;
    if(earlyTicks>=6) return error();
    if(time>=range().endSeconds) advance();
  }
  return {
    ready(){
      if(closed) return;
      api.cueVideoById(range());
      change("ready");
    },
    play(){
      if(closed) return;
      const replay = status==="finished";
      change("loading");
      if(replay){
        index=0;
        api.loadVideoById(range());
      }else api.playVideo();
    },
    state(code:number){
      if(closed) return;
      if(code===1){
        earlyTicks=0;
        change("playing");
        timer=setInterval(tick,75);
        tick();
      }else if(code===0) advance();
      else if(code===2 && status==="playing") change("paused");
      else if(code===3 && status==="playing") change("loading");
    },
    blocked(){ if(!closed) change("blocked"); },
    error,
    dispose(){
      closed=true;
      clearInterval(timer);
      clearTimeout(timeout);
    }
  };
}

interface Player extends Controls { destroy():void }
interface Options {
  width:string;
  height:string;
  playerVars:{origin:string; playsinline:number};
  events:{
    onReady():void;
    onStateChange(event:{data:number}):void;
    onError():void;
    onAutoplayBlocked():void;
  };
}
type Factory = new (element: HTMLElement, options:Options)=>Player;
declare global {
  interface Window {
    YT?:{Player?:Factory};
    onYouTubeIframeAPIReady?:()=>void;
  }
}

// The app has one active lesson. Remove pending callbacks on navigation and retry.
export function connect(host:HTMLElement, id:string, duration:number, clips:Clip[], update:(s:Status)=>void){
  let player:Player | undefined;
  let session:ReturnType<typeof sequence> | undefined;
  let disposed=false;
  let script:HTMLScriptElement | undefined;
  const previous = window.onYouTubeIframeAPIReady;
  const timeout = window.setTimeout(fail,12000);
  function cleanup(){
    disposed=true;
    window.clearTimeout(timeout);
    session?.dispose();
    player?.destroy();
    player=undefined;
    script?.remove();
    if(window.onYouTubeIframeAPIReady===ready) window.onYouTubeIframeAPIReady=previous;
    host.replaceChildren();
  }
  function fail(){
    if(disposed) return;
    cleanup();
    update("error");
  }
  function ready(){
    if(disposed || player) return;
    if(!window.YT?.Player) return fail();
    const target = document.createElement("div");
    host.replaceChildren(target);
    try {
      player=new window.YT.Player(target,{
        width:"100%",height:"100%",playerVars:{origin:window.location.origin,playsinline:1},
        events:{
          onReady(){window.clearTimeout(timeout); session?.ready();},
          onStateChange(event){session?.state(event.data);},
          onAutoplayBlocked(){session?.blocked();},
          onError:fail
        }
      });
      session=sequence(player,id,duration,clips,s=>s==="error" ? fail() : update(s));
    } catch { fail(); }
  }
  if(window.YT?.Player) ready();
  else {
    window.onYouTubeIframeAPIReady=ready;
    script=document.createElement("script");
    script.src="https://www.youtube.com/iframe_api";
    script.onerror=fail;
    document.head.append(script);
  }
  return {play:()=>session?.play(),dispose:cleanup};
}
