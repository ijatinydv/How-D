import {setupDownloads} from "./download.mjs";
import {lookup} from "./service.mjs";
import {readyIndex} from "./catalog.mjs";
import {Index,selection} from "./index.mjs";
import {capture,sourceVideo} from "./source.mjs";

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const tabId=Number(params.get("tab")), id=params.get("v");
const view=$("view"), ctx=view.getContext("2d");
const small=new OffscreenCanvas(320,180).getContext("2d",{willReadFrequently:true});
const video=document.createElement("video");
video.muted=true;
const index=new Index();
let prepared,request,cutoff=Infinity;
const catalog=fetch(chrome.runtime.getURL("catalog.json")).then(r=>r.json()).catch(()=>({}));
let reopening=false;
let active=false,finished=false,session=0,timer,stream,rect,drag,adding=false;
let boxes=[],clips=[],moments=[],queue=[],replaying=false;

const refreshDownloads=setupDownloads(id,()=>clips.filter(c=>c.enabled));

function message(text){ $("status").textContent=text; }
function clock(t){
  return Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
}
async function source(command="read",value=0){
  const [frame]=await chrome.scripting.executeScript({
    target:{tabId},func:sourceVideo,args:[id,command,value]
  });
  if(!frame?.result || frame.result.changed) throw Error("Video changed");
  return frame.result;
}
function release(){
  request?.abort();
  active=false;
  clearTimeout(timer);
  stream?.getTracks().forEach(track=>track.stop());
  video.srcObject=null;
  index.gap();
  small.clearRect(0,0,320,180);
}
function stopReplay(alreadyPaused=false){
  if(!replaying) return;
  reopening=false;
  replaying=false;
  session++;
  clearTimeout(timer);
  $("play").textContent="Replay selected";
  if(!alreadyPaused) source("pause").catch(()=>{});
}
function closeSession(){
  session++;
  stopReplay();
  release();
  index.events.length=0;
  view.width=view.width;
  $("downloads").hidden=$("work").hidden=$("results").hidden=$("intro").hidden=true;
  $("cancelExport").click();
  $("reset").hidden=false;
  $("reset").textContent="Close";
  $("reset").onclick=()=>window.close();
  message("Session ended. Open HOW’D again from the video tab.");
}
function finish(){
  session++;
  release();
  source("pause").catch(()=>{});
  finished=true;
  $("finish").hidden=true;
  $("hint").textContent="Drag a box on the last observed frame. Add another region for an earlier equation or design setting.";
  message(index.events.length ? "Select a detail to build your replay." : "No stable changes observed. Try a longer section with a fixed camera.");
}
async function sample(token){
  if(!active || token!==session) return;
  try {
    const state=await source();
    if(!active || token!==session) return;
    if(state.ad || state.wait || state.hidden){
      index.gap();
      message(state.hidden ? "Keep the entire video visible in its tab." : "Waiting for tutorial playback…");
    }else if(video.videoWidth && video.readyState>=2){
      const [x,y,w,h]=state.rect;
      const W=video.videoWidth,H=video.videoHeight;
      const height=Math.round(800*h*H/(w*W));
      if(view.height!==height){ view.height=height; index.gap(); }
      ctx.drawImage(video,x*W,y*H,w*W,h*H,0,0,800,height);
      if(prepared?.length){
        cutoff=state.time;
        index.events=prepared.filter(event=>event.time<=cutoff);
        $("stats").textContent="Full lesson · edits through "+clock(cutoff);
        finish();
        $("hint").textContent="Select a detail on this frame. Earlier edits are available even if you skipped them.";
        if(!index.events.length) message("No edits before this frame. Reopen HOW’D later in the tutorial.");
        return;
      }
      small.drawImage(view,0,0,320,180);
      if(!state.paused || index.last<0) index.add(state.time,small.getImageData(0,0,320,180).data);
      $("stats").textContent=clock(index.observed)+" watched · "+index.events.length+" change samples";
      message(state.paused ? "Playback paused. Resume the source or finish tracing." : "Tracing visible changes locally…");
      if(index.samples>=7200){finish();return;}
    }
    timer=setTimeout(()=>sample(token),220);
  } catch {closeSession();}
}

async function start(){
  request?.abort();
  $("start").disabled=true;
  const token=++session;
  try {
    message("Locating the video frame…");
    let state=await source("frame");
    for(let i=0;i<8 && (state.hidden || state.wait);i++){
      await new Promise(resolve=>setTimeout(resolve,200));
      if(token!==session) return;
      state=await source("frame");
    }
    if(state.wait || state.ad || state.hidden){
      $("start").disabled=false;
      message(state.hidden ? "The player is partly off screen. Fit the video in the tab and retry." :
        state.ad ? "Wait for the ad to end, then retry." : "The video is still loading. Retry once it plays.");
      return;
    }
    const entries=await catalog;
    prepared=readyIndex(entries,id,state.duration);
    if(entries[id]?.events?.length && !prepared){
      $("start").disabled=false;
      message("This cut has a different duration. The full index cannot be used.");
      return;
    }
    if(token!==session) return;
    if(prepared?.length) await source("pause");
    const input=await capture(tabId);
    if(token!==session){input.getTracks().forEach(track=>track.stop());return;}
    stream=input;
    video.srcObject=stream;
    await video.play();
    if(token!==session) return;
    stream.getVideoTracks()[0].onended=()=>{if(active) finish();};
    $("intro").hidden=true;
    $("work").hidden=$("reset").hidden=false;
    active=true;
    sample(token);
  }catch{
    release();
    $("start").disabled=false;
    message("Couldn’t access the video. Open the extension from the active watch tab and allow tab capture.");
  }
}

function draw(box){
  $("box").hidden=!box;
  if(!box) return;
  const [left,top,width,height]=box.map(n=>n*100+"%");
  Object.assign($("box").style,{left,top,width,height});
}
function point(event){
  const r=view.getBoundingClientRect();
  return [(event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height].map(v=>Math.max(0,Math.min(1,v)));
}
function select(box){
  stopReplay();
  rect=box;
  draw(rect);
  boxes=adding ? [...boxes,box] : [box];
  adding=false;
  $("add").disabled=boxes.length>=5;
  clips=[];
  for(const hit of boxes.flatMap(b=>index.find(b)).sort((a,b)=>a.start-b.start)){
    hit.end=Math.min(hit.end,cutoff);
    const last=clips.at(-1);
    if(last && last.end>=hit.start) last.end=Math.max(last.end,hit.end);
    else clips.push({...hit,enabled:true});
  }
  moments=clips.length ? [clips[0].start,...clips.map(c=>c.end-.3)] : [];
  $("history").hidden=!moments.length;
  $("step").max=String(Math.max(0,moments.length-1));
  $("step").value="0";
  $("moment").textContent="Before";
  $("results").hidden=false;
  $("list").replaceChildren();
  clips.forEach((clip,i)=>{
    const row=document.createElement("div");
    row.className="row";
    const check=document.createElement("input");
    check.type="checkbox";
    check.checked=true;
    check.setAttribute("aria-label","Include clip "+(i+1));
    check.onchange=()=>{ stopReplay();clip.enabled=check.checked;summary(); };
    const jump=document.createElement("button");
    jump.textContent="▶  "+clock(clip.start)+" – "+clock(clip.end)+"   ·   "+(clip.end-clip.start).toFixed(1)+"s";
    jump.onclick=()=>play([clip]);
    const solo=document.createElement("button");
    solo.textContent="Only";
    solo.className="solo";
    solo.setAttribute("aria-label","Keep only clip "+(i+1));
    solo.onclick=()=>{
      stopReplay();
      $("list").querySelectorAll("input").forEach((input,j)=>{
        input.checked=clips[j].enabled=i===j;
      });
      summary();
    };
    row.append(check,jump,solo);
    $("list").append(row);
  });
  message(clips.length ? "Review the matches. Playback runs in the original tab." : "No edits here. Try a larger area or a different region.");
  summary();
}
function summary(){
  const chosen=clips.filter(c=>c.enabled);
  $("summary").textContent=boxes.length+(boxes.length===1 ? " region · " : " regions · ")+
    chosen.length+(chosen.length===1 ? " clip · " : " clips · ")+
    chosen.reduce((n,c)=>n+c.end-c.start,0).toFixed(1)+"s selected";
  $("play").disabled=!chosen.length;
  refreshDownloads();
}
function play(items){
  stopReplay();
  queue=items.slice();
  replaying=true;
  $("play").textContent="Stop replay";
  next(++session);
}
async function next(token){
  if(token!==session) return;
  const clip=queue.shift();
  if(!clip){stopReplay(true);message("Replay complete.");return;}
  try{
    message("Seeking to "+clock(clip.start)+"…");
    const seek=await source("inspect",clip.start);
    if(token!==session) return;
    if(!seek.paused){stopReplay();message("Wait for the main video to load and retry.");return;}
    const started=Date.now();
    let reopened=false;
    const deadline=started+40000;
    // YouTube may replace a buffered range during a long backward seek.
    // Wait for the media element to settle before requesting playback.
    while(token===session){
      let state;
      try{ state=await source(); }
      catch(error){
        if(!reopening) throw error;
        state={wait:true};
      }
      if(token!==session) return;
      if(state.wait && !reopened && Date.now()-started>4500){
        const tab=await chrome.tabs.get(tabId);
        if(token!==session) return;
        const url=new URL(tab.url);
        if(["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname) && url.searchParams.get("v")===id){
          reopened=true;
          reopening=true;
          message("Seek stalled. Reopening this video at "+clock(clip.start)+"…");
          url.searchParams.set("t",Math.floor(clip.start)+"s");
          url.searchParams.delete("start");
          await chrome.tabs.update(tabId,{url:url.href});
          await new Promise(resolve=>setTimeout(resolve,1200));
          continue;
        }
      }
      if(state.ad || Date.now()>deadline){
        stopReplay();message("The video is still loading or showing an ad. Retry when ready.");return;
      }
      if(!state.wait && reopened && !state.ad && state.time>=Math.floor(clip.start) && state.time<clip.end){
        if(Math.abs(state.time-clip.start)>.12){
          await source("inspect",clip.start);
          await new Promise(resolve=>setTimeout(resolve,150));
          continue;
        }
      }
      if(!state.wait && Math.abs(state.time-clip.start)<.75){
        reopening=false;
        if(!state.paused) break;
        const result=await source("resume");
        if(token!==session) return;
        if(result.started) break;
        if(result.blocked && result.reason!=="AbortError"){
          stopReplay();message("Press Play in the original tab once, then retry here.");return;
        }
      }
      await new Promise(resolve=>setTimeout(resolve,150));
    }
    if(token!==session) return;
    message("Playing from "+clock(clip.start)+" in the video tab.");
    const poll=async()=>{
      if(token!==session) return;
      try{
        const state=await source("progress",clip.end);
        if(token!==session) return;
        if(state.wait && Date.now()<deadline){ timer=setTimeout(poll,150);return; }
        if(state.ad || state.wait){stopReplay();message("Playback interrupted. Retry when ready.");return;}
        if(state.ended) return next(token);
        if(state.paused){stopReplay();message("Replay paused in the original tab.");return;}
        timer=setTimeout(poll,80);
      }catch{closeSession();}
    };
    await poll();
  }catch{closeSession();}
}

view.onpointerdown=e=>{
  if(!finished || !e.isPrimary) return;
  view.setPointerCapture(e.pointerId);
  drag=point(e);
};
view.onpointermove=e=>{if(drag && e.isPrimary) draw(selection(drag,point(e)));};
view.onpointerup=e=>{if(drag && e.isPrimary){select(selection(drag,point(e)));drag=null;}};
view.onpointercancel=()=>{drag=null;draw(rect);};
view.onkeydown=e=>{
  if(!finished || !["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Enter"].includes(e.key)) return;
  e.preventDefault();
  const box=rect?.slice() || [.45,.45,.1,.1];
  const axis=Number(["ArrowUp","ArrowDown"].includes(e.key));
  const delta=["ArrowLeft","ArrowUp"].includes(e.key) ? -.02 : .02;
  if(e.key!=="Enter"){
    if(e.shiftKey) box[axis+2]=Math.min(1-box[axis],Math.max(.025,box[axis+2]+delta));
    else box[axis]=Math.max(0,Math.min(1-box[axis+2],box[axis]+delta));
  }
  select(box);
};
$("step").oninput=async()=>{
  stopReplay();
  const i=$("step").valueAsNumber;
  const time=moments[i];
  $("moment").textContent=(i ? "Edit "+i : "Before")+" · "+clock(time);
  try{
    const state=await source("inspect",time);
    message(state.paused ? "Inspect the paused frame in the original tab." : "Wait for the video to be ready.");
  }catch{closeSession();}
};
$("lookup").onclick=async()=>{
  const button=$("lookup");
  const notify=text=>{$("lookupStatus").textContent=text;};
  if(request){
    request.abort();
    request=null;
    button.textContent="Check local index";
    notify("Check cancelled. You can still trace playback.");
    return;
  }
  const controller=request=new AbortController();
  button.textContent="Cancel check";
  notify("Waiting for Chrome permission. Allow access to the local index service to continue.");
  try{
    const allowed=await chrome.permissions.request({origins:["http://127.0.0.1/*"]});
    if(controller.signal.aborted) return;
    if(!allowed){
      notify("Local access was declined. Retry and allow access, or trace playback below.");
      return;
    }
    notify("Checking this video on port 4175…");
    const data=await lookup(id,controller.signal,notify);
    if(controller.signal.aborted) return;
    if(!data?.events.length){
      notify(data ? "No stable edits found. Try live tracing." :
        "The service is online, but this video isn’t registered. Return to the section you want, start tracing, then press Play.");
      return;
    }
    const state=await source();
    if(controller.signal.aborted) return;
    if(!Number.isFinite(state.duration) || Math.abs(data.durationMs/1000-state.duration)>1){
      notify("Cannot confirm the cut. Wait for the main video or use live tracing.");
      return;
    }
    (await catalog)[id]=data;
    $("shared").hidden=true;
    $("hint").textContent="Full index ready. Pause at the finished detail and choose Use current frame.";
    $("start").textContent="Use current frame";
    message("Earlier edits are searchable.");
  }catch(error){
    if(!controller.signal.aborted) notify(error instanceof TypeError ?
      "No connection to the local HOW’D service on port 4175. Start the service and retry, or trace playback below." :
      error.name==="TimeoutError" ? "The local service timed out. Retry the check." :
      "Couldn’t load an index. "+error.message+" Try live tracing below.");
  }finally{
    if(request===controller){
      request=null;
      button.textContent="Retry local check";
    }
  }
};
$("start").onclick=start;
$("finish").onclick=finish;
$("play").onclick=()=>replaying ? stopReplay() : play(clips.filter(c=>c.enabled));
$("clear").onclick=()=>{
  stopReplay();adding=false;boxes=[];clips=[];refreshDownloads();rect=null;draw(null);
  $("results").hidden=true;message("Select another detail.");
};
$("add").onclick=()=>{adding=true;message("Select another area to include its changes.");};
$("reset").onclick=()=>{closeSession();window.close();};
window.addEventListener("pagehide",()=>{stopReplay();release();});
if(!tabId || !id){
  $("intro").hidden=true;
  $("hint").textContent="Open a YouTube watch page, then click the HOW’D toolbar icon there.";
}else{
  catalog.then(data=>{
    if(data[id]?.events?.length){
      $("hint").textContent="This video has a full index. Pause on a finished detail to find its earlier edits.";
      $("start").textContent="Use current frame";
    }else{
      $("shared").hidden=false;
      $("hint").textContent="No built-in index for this video. Go back to the part you want, start tracing and play it. Skipped sections need a registered recording.";
    }
  });
  chrome.tabs.onRemoved.addListener(tab=>{if(tab===tabId) closeSession();});
  chrome.tabs.onUpdated.addListener((tab,info)=>{
    if(tab===tabId && ((!reopening && info.status==="loading") || (info.url && new URL(info.url).searchParams.get("v")!==id))) closeSession();
  });
}
