import {setupViewer} from "./viewer.mjs";
import {Samples,captureSample} from "./evidence.mjs";
import {setupTutor} from "./tutor.mjs";
import {scanEarlier} from "./scan.mjs";
import {setupDownloads} from "./download.mjs";
import {lookup} from "./service.mjs";
import {readyIndex} from "./catalog.mjs";
import {Index,selection} from "./index.mjs";
import {planLesson} from "./practice.mjs";
import {buildPersonalizedLesson,lessonFromPlan,planSummary} from "./personalized.mjs";
import {lesson} from "./library.mjs";
import {capture,sourceVideo,presentLesson} from "./source.mjs";

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const tabId=Number(params.get("tab")), id=params.get("v");
const view=$("view"), ctx=view.getContext("2d");
const small=new OffscreenCanvas(320,180).getContext("2d",{willReadFrequently:true});
const video=document.createElement("video");
video.muted=true;
let index=new Index(),scan;
let prepared,request,cutoff=Infinity;
const catalog=fetch(chrome.runtime.getURL("catalog.json")).then(r=>r.json()).catch(()=>({}));
let reopening=false;
let active=false,finished=false,session=0,timer,stream,rect,drag,adding=false;
let boxes=[],clips=[],moments=[],queue=[],replaying=false;

const samples=new Samples();
let guide=[],teaching=null,options,duration;
function activeCaptions(){
  return $("captions").checked ? guide.map(({clip,step})=>({
    start:clip.start,end:clip.end,text:step.caption??step.change
  })) : [];
}
function preferences(){
  return {rate:Number($("rate").value),zoom:Number($("zoom").value),box:rect};
}
const viewer=setupViewer({id,tabId,source,stop:stopReplay,start:startQueue,
  teaching:()=>teaching,
  draft(guided){
    const selected=guided ? guide.map(item=>item.clip) : clips.filter(c=>c.enabled);
    return {version:1,videoId:id,duration,title:"My tutorial · "+clock(selected[0].start),
      clips:selected,captions:activeCaptions(),repeat:Number($("repeat").value),...preferences()};
  }
});
const refreshTutor=setupTutor(play,clock,(steps,meta)=>{
  if(guide.length) stopReplay();
  guide=steps;
  teaching=meta?.teach && steps.length ? {level:meta.level,steps} : null;
  $("guideOption").hidden=$("captionOption").hidden=!steps.length;
  $("captions").checked=false;
  $("guided").textContent="▶ Play guided lesson · "+steps.length+(steps.length===1?" step":" steps");
  renderPersonal();
});
function snapshotGuide(){
  return guide.map(item=>({rank:item.rank,clip:{start:item.clip.start,end:item.clip.end},step:{...item.step}}));
}
function currentPlan(){
  if(!teaching || !guide.length || !rect || !Number.isFinite(duration)) return null;
  return buildPersonalizedLesson({steps:snapshotGuide(),level:teaching.level,videoId:id,duration,box:rect});
}
function renderPersonal(){
  const plan=currentPlan();
  $("personalLesson").hidden=$("personalJump").hidden=!plan;
  $("watchGuide").classList.toggle("primary",!plan);
  if(!plan) return;
  $("personalLevel").textContent=teaching.level==="advanced"?"Advanced":"Beginner";
  $("personalPlan").textContent=planSummary(plan).join("\n");
}
$("lesson").addEventListener("input",()=>renderPersonal());
$("jumpPersonal").onclick=()=>{
  $("watchPersonal").scrollIntoView({block:"nearest"});
  $("watchPersonal").focus();
};
$("watchPersonal").onclick=()=>{
  const plan=currentPlan();
  if(!plan) return;
  const notes={level:teaching.level,steps:plan.chapters.map(chapter=>guide.find(item=>item.step.row===chapter.row))};
  viewer.openPersonalized(lesson(lessonFromPlan(plan,"My video lesson · "+clock(plan.chapters[0].start))),notes);
};
const refreshDownloads=setupDownloads(id,()=>clips.filter(c=>c.enabled));

function message(text){ $("status").textContent=text; viewer.note(text); }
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
  $("library").disabled=false;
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
  viewer.stopped(alreadyPaused);
  session++;
  clearTimeout(timer);
  queue=[];
  $("position").textContent="";
  $("settings").disabled=$("captions").disabled=false;
  $("play").textContent="Replay on YouTube";
  if(!alreadyPaused) source("pause").catch(()=>{});
}
function closeSession(){
  viewer.close();
  samples.clear();
  refreshTutor();
  if(scan) source("inspect",cutoff).catch(()=>{});
  scan?.abort();
  scan=null;
  $("scanning").hidden=true;
  session++;
  stopReplay();
  release();
  index=new Index();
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

async function runScan(token,state,quick){
  const controller=scan=new AbortController();
  cutoff=state.time;
  $("finish").hidden=true;
  $("scanning").hidden=false;
  const from=quick ? Math.max(0,cutoff-60) : 0;
  const span=cutoff-from;
  $("progress").max=span;
  $("progress").value=0;
  $("partial").disabled=true;
  $("hint").textContent="Saved frame at "+clock(cutoff)+" · Select your detail after scanning.";
  $("stats").textContent="Preparing playback…";
  message("Rewinding the source tab. Keep the video visible and let it play.");
  const [x,y,w,h]=state.rect;
  view.height=Math.round(800*h*video.videoHeight/(w*video.videoWidth));
  ctx.drawImage(video,x*video.videoWidth,y*video.videoHeight,w*video.videoWidth,h*video.videoHeight,0,0,800,view.height);
  small.drawImage(video,x*video.videoWidth,y*video.videoHeight,w*video.videoWidth,h*video.videoHeight,0,0,320,180);
  index.track(small.getImageData(0,0,320,180).data,from);
  let reason;
  try{
    reason=await scanEarlier({cutoff,start:from,rate:state.rate,index,signal:controller.signal,
      async source(command,value){
        try{return await source(command,value);}
        catch(error){
          if(reopening && command==="frame") return {wait:true};
          throw error;
        }
      },
      pixels([x,y,w,h],time){
        if(video.readyState<2) return;
        const W=video.videoWidth,H=video.videoHeight;
        captureSample(samples,time,video,[x,y,w,h]);
        small.drawImage(video,x*W,y*H,w*W,h*H,0,0,320,180);
        return small.getImageData(0,0,320,180).data;
      },
      onAd:()=>message("Waiting for the ad to finish. Scanning will resume automatically."),
      progress(t){
        reopening=false;
        $("progress").value=t-from;
        $("partial").disabled=!index.events.length;
        $("stats").textContent=clock(t)+" / "+clock(cutoff);
        message("Scanning earlier playback · "+index.events.length+" change samples");
      },
      async reopen(checkpoint){
        const tab=await chrome.tabs.get(tabId);
        controller.signal.throwIfAborted();
        const url=new URL(tab.url);
        if(url.hostname.endsWith(".youtube.com") && url.searchParams.get("v")===id){
          reopening=true;
          url.searchParams.set("t",Math.max(1,Math.floor(checkpoint))+"s");
          url.searchParams.delete("start");
          message("Recovering playback near "+clock(checkpoint)+"…");
          await chrome.tabs.update(tabId,{url:url.href});
          await new Promise(resolve=>setTimeout(resolve,1600));
        }
      }
    });
  }catch{
    reason=controller.signal.aborted ? controller.signal.reason : "Scan interrupted.";
  }
  if(token!==session) return;
  release();
  $("scanning").hidden=true;
  message("Returning to your saved frame…");
  const restored=await source("inspect",cutoff).catch(()=>null);
  if(token!==session) return;
  reopening=false;
  scan=null;
  index.target=null;
  const warning=restored?.paused ? "" : " Return to the saved time manually.";
  if(reason==="Cancelled." || (!index.events.length && index.history.length<5)){
    samples.clear();
    index=new Index();
    cutoff=Infinity;
    $("intro").hidden=$("finish").hidden=false;
    $("work").hidden=$("reset").hidden=true;
    $("watchEdits").disabled=$("start").disabled=$("quick").disabled=$("scan").disabled=false;
    $("hint").textContent="Pause on the finished detail and scan again, or trace while you watch.";
    message((reason || "No stable changes detected. Try a fixed view.")+warning);
    return;
  }
  finished=true;
  $("stats").textContent=(from ? "Since "+clock(from)+" / " : "")+clock(Math.min(index.observed,span))+" of "+clock(span)+" observed · "+index.events.length+" change samples";
  $("hint").textContent="Select a detail on your saved frame to find earlier edits.";
  const coverage=span-index.observed>2
    ? " Some playback was missed. Trace missing sections manually if needed."
    : " Only observed changes are searchable.";
  message((reason || "Scan complete.")+coverage+warning+(from ? " For older edits, reopen HOW’D and scan from start." : ""));
}
$("partial").onclick=()=>scan?.abort("Partial scan.");
$("cancelScan").onclick=()=>scan?.abort("Cancelled.");

async function start(earlier=false,quick=false){
  $("quick").disabled=$("scan").disabled=true;
  request?.abort();
  $("watchEdits").disabled=$("start").disabled=true;
  $("library").disabled=true;
  const token=++session;
  try {
    message("Locating the video frame…");
    let state=await source("frame");
    for(let i=0;i<25 && (state.hidden || state.wait);i++){
      await new Promise(resolve=>setTimeout(resolve,200));
      if(token!==session) return;
      state=await source("frame");
    }
    if(state.wait || state.ad || state.hidden){
      $("watchEdits").disabled=$("start").disabled=false;
      message(state.hidden ? "The player is partly off screen. Fit the video in the tab and retry." :
        state.ad ? "Wait for the ad to end, then retry." : "The video is still loading. Retry once it plays.");
      return;
    }
    const entries=await catalog;
    duration=state.duration;
    prepared=readyIndex(entries,id,state.duration);
    if(entries[id]?.events?.length && !prepared){
      $("watchEdits").disabled=$("start").disabled=false;
      message("This cut has a different duration. The full index cannot be used.");
      return;
    }
    if(token!==session) return;
    if(earlier && (!Number.isFinite(state.duration) || state.time<2)){
      $("watchEdits").disabled=$("start").disabled=false;
      message("Pause at least two seconds into a recorded tutorial.");
      return;
    }
    if(prepared?.length || earlier) await source("pause");
    const input=await capture(tabId);
    if(token!==session){input.getTracks().forEach(track=>track.stop());return;}
    stream=input;
    video.srcObject=stream;
    await video.play();
    if(token!==session) return;
    stream.getVideoTracks()[0].onended=()=>{
      if(scan) scan.abort("Capture ended.");
      else if(active) finish();
    };
    $("intro").hidden=true;
    $("work").hidden=$("reset").hidden=false;
    active=true;
    if(earlier){
      const paused=await source("frame");
      if(token!==session) return;
      if(!paused.rect || paused.hidden){closeSession();return;}
      await runScan(token,paused,quick);
    }else sample(token);
  }catch{
    release();
    $("watchEdits").disabled=$("start").disabled=false;
    message("Couldn’t access the video. Open the extension from the active watch tab and allow tab capture.");
  }finally{
    $("library").disabled=active;
    if(!$("intro").hidden) $("quick").disabled=$("scan").disabled=false;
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
  renderMatches(false);
}
function renderMatches(all){
  stopReplay();
  clips=[];
  const raw=boxes.flatMap(b=>index.find(b));
  const hits=all || !index.history ? raw : boxes.flatMap(b=>index.picks(b,cutoff));
  $("matches").hidden=!index.history || !raw.length;
  $("matches").textContent=all ? "Back to suggested clips" : "Review all detected changes";
  $("matches").onclick=()=>renderMatches(!all);
  for(const hit of hits.sort((a,b)=>a.start-b.start)){
    hit.start=Math.max(hit.start,index.start || 0);
    hit.end=Math.min(hit.end,cutoff,duration);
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
  $("watch").disabled=$("play").disabled=!chosen.length;
  refreshDownloads();
  refreshTutor(samples,index.events,clips,rect);
}
function play(items){
  stopReplay();
  startQueue(planLesson(items,Number($("repeat").value),activeCaptions()),preferences());
}
function startQueue(parts,settings){
  queue=parts;
  if(!queue.length) return;
  options=settings;
  $("settings").disabled=$("captions").disabled=true;
  replaying=true;
  $("play").textContent="Stop replay";
  if(!$("viewer").open) $("practice").scrollIntoView({block:"nearest"});
  next(++session);
}
async function next(token){
  if(token!==session) return;
  const clip=queue.shift();
  if(!clip){
    if(options?.personal){
      replaying=false;
      session++;
      clearTimeout(timer);
      queue=[];
      $("settings").disabled=$("captions").disabled=false;
      $("play").textContent="Replay on YouTube";
      viewer.finishLesson();
      message("Replay complete.");
      return;
    }
    stopReplay(true);message("Replay complete.");return;
  }
  try{
    $("position").textContent="Clip "+clip.number+" of "+clip.total+" · Pass "+clip.pass+" of "+clip.repeat+
      " · "+clock(clip.start)+" – "+clock(clip.end);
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
        if(options.personal || options.rate || options.zoom>1 || clip.cues.length){
          const [frame]=await chrome.scripting.executeScript({
            target:{tabId},func:presentLesson,args:[id,{...options,cues:options.personal?[]:clip.cues,end:clip.end}]
          });
          if(token!==session) return;
          if(!frame?.result?.ready){
            stopReplay();message("Couldn’t apply practice settings. Check the original player and retry.");return;
          }
        }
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
    message("Playing from "+clock(clip.start)+($("viewer").open?" in the original footage.":" in the video tab."));
    let waitingSince;
    const poll=async()=>{
      if(token!==session) return;
      try{
        const state=await source("progress",clip.end);
        if(token!==session) return;
        if(!state.wait) waitingSince=undefined;
        else waitingSince??=Date.now();
        if(state.wait && Date.now()-waitingSince>4500 && !clip.retried){
          const tab=await chrome.tabs.get(tabId);
          if(token!==session) return;
          const url=new URL(tab.url);
          if(url.hostname.endsWith(".youtube.com") && url.searchParams.get("v")===id){
            reopening=true;
            message("Playback stalled. Restarting this clip once...");
            url.searchParams.set("t",Math.floor(clip.start)+"s");
            url.searchParams.delete("start");
            await chrome.tabs.update(tabId,{url:url.href});
            await new Promise(resolve=>setTimeout(resolve,2200));
            if(token!==session) return;
            queue.unshift({...clip,retried:true});
            return next(token);
          }
        }
        if(state.wait && Date.now()<deadline){ timer=setTimeout(poll,150);return; }
        if(state.ad || state.wait){stopReplay();message("Playback interrupted. Retry when ready.");return;}
        if(state.ended){
          if(options?.personal && clip.pauseAfter){
            replaying=false;
            session++;
            clearTimeout(timer);
            queue=[];
            $("settings").disabled=$("captions").disabled=false;
            $("play").textContent="Replay on YouTube";
            viewer.checkpoint(clip);
            message("Practice this step, then continue.");
            return;
          }
          return next(token);
        }
        viewer.sync(clip,state.time);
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
        "The service is online, but this video isn’t registered. Choose Scan earlier playback instead.");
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
    $("traceOptions").hidden=true;
    $("start").hidden=false;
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
$("start").onclick=$("watchEdits").onclick=()=>start();
$("quick").onclick=()=>start(true,true);
$("scan").onclick=()=>start(true);
$("finish").onclick=finish;
$("guided").onclick=()=>play(guide.map(item=>item.clip));
$("play").onclick=()=>replaying ? stopReplay() : play(clips.filter(c=>c.enabled));
$("clear").onclick=()=>{
  stopReplay();adding=false;boxes=[];clips=[];refreshDownloads();refreshTutor();rect=null;draw(null);
  $("results").hidden=true;message("Select another detail.");
};
$("add").onclick=()=>{adding=true;message("Select another area to include its changes.");};
$("reset").onclick=()=>{closeSession();window.close();};
window.addEventListener("pagehide",()=>{if(scan) source("inspect",cutoff).catch(()=>{});stopReplay();release();});
if(!tabId || !id){
  $("welcome").hidden=false;
  $("intro").hidden=true;
  $("hint").textContent="Open a YouTube watch page, then click the HOW’D toolbar icon there.";
}else{
  catalog.then(data=>{
    $("intro").hidden=false;
    if(data[id]?.events?.length){
      $("hint").textContent="This video has a full index. Pause on a finished detail to find its earlier edits.";
      $("start").textContent="Use current frame";
    }else{
      $("shared").hidden=false;
      $("traceOptions").hidden=false;
      $("start").hidden=true;
      $("hint").textContent="Skipped ahead? Pause on the finished detail, then scan earlier playback.";
    }
  });
  chrome.tabs.onRemoved.addListener(tab=>{if(tab===tabId) closeSession();});
  chrome.tabs.onUpdated.addListener((tab,info)=>{
    if(tab===tabId && ((!reopening && info.status==="loading") || (info.url && new URL(info.url).searchParams.get("v")!==id))) closeSession();
  });
}
