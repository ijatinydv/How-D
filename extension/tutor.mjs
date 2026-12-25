import {comparisons,sheet,rgb} from "./evidence.mjs";

const $=id=>document.getElementById(id);
const endpoint="http://127.0.0.1:4175/v2/tutor";

export function guideBody(goal,level,rows,image,teach){
  const body={goal,level,rows,rgb:image};
  if(teach) body.teach=true;
  return body;
}

export function requestGuide(hostedOrigin,signal,body){
  return fetch(hostedOrigin ? new URL("/v2/tutor",hostedOrigin) : endpoint,{method:"POST",credentials:"omit",redirect:"error",
    cache:"no-store",referrerPolicy:"no-referrer",headers:{"Content-Type":"application/json"},
    signal:AbortSignal.any([signal,AbortSignal.timeout(hostedOrigin ? 120000 : 40000)]),
    body:JSON.stringify(body)});
}

export function retryWait(response){
  const seconds=Number(response.headers?.get?.("Retry-After"));
  if(!Number.isInteger(seconds) || seconds<1) return "a little while";
  if(seconds<60) return seconds+(seconds===1?" second":" seconds");
  const minutes=Math.ceil(seconds/60);
  if(minutes<60) return minutes+(minutes===1?" minute":" minutes");
  const hours=Math.ceil(minutes/60);
  return hours+(hours===1?" hour":" hours");
}

export function noteAt(steps,time){
  const active=(steps||[]).filter(item=>time>=item.clip.start && time<item.clip.end);
  if(!active.length) return null;
  return active.sort((a,b)=>b.clip.start-a.clip.start || a.rank-b.rank)[0];
}

export function sourceAt(track,at){
  if(!track?.parts?.length) return null;
  if(at>=track.length){
    const last=track.parts.at(-1);
    return last.end;
  }
  const part=track.parts.findLast(clip=>clip.offset<=at) || track.parts[0];
  return part.start+Math.max(0,at-part.offset);
}

export function resolveSteps(result,rows){
  if(!Array.isArray(result?.steps) || result.steps.length>3) throw Error("Invalid guide");
  const seen=new Set();
  return result.steps.map((step,i)=>{
    if(!Number.isInteger(step?.row) || !rows[step.row-1] || seen.has(step.row) ||
       [step.change,step.why,step.practice].some(t=>typeof t!=="string" || !t.trim() || t.length>320))
      throw Error("Invalid guide");
    seen.add(step.row);
    return {step,clip:rows[step.row-1],rank:i+1};
  }).sort((a,b)=>a.clip.start-b.clip.start);
}

function display(steps,play,clock,preview){
  const output=$("lesson");
  output.replaceChildren();
  if(!steps.length) return;
  const best=steps.find(s=>s.rank===1);
  const top=document.createElement("button");
  top.className="primary";
  top.textContent="▶ Replay original · "+clock(best.clip.start)+" – "+clock(best.clip.end);
  top.onclick=()=>play([best.clip]);
  output.append(top);
  steps.forEach(({step,clip,rank},index)=>{
    const article=document.createElement("article");
    const image=document.createElement("canvas");
    image.width=384;
    image.height=144;
    image.getContext("2d").drawImage(preview,0,(step.row-1)*144,384,144,0,0,384,144);
    const badge=document.createElement("small");
    badge.textContent=rank===1 ? "BEST MATCH" : "POSSIBLE MATCH · VERIFY IN REPLAY";
    const title=document.createElement("h3");
    title.textContent=(index+1)+". "+step.change;
    const explanation=document.createElement("p");
    explanation.textContent=step.why;
    const practice=document.createElement("p");
    practice.textContent="Try it · "+step.practice;
    const replay=document.createElement("button");
    replay.textContent="▶ "+clock(clip.start)+" – "+clock(clip.end)+(rank===1?" · Top pick":"");
    replay.onclick=()=>play([clip]);
    const notes=document.createElement("details");
    const summary=document.createElement("summary");
    summary.textContent="Optional AI notes · Verify against the video";
    const label=document.createElement("label");
    label.textContent="Replay caption · Clear to omit";
    const editor=document.createElement("textarea");
    editor.maxLength=320;
    editor.value=step.change;
    editor.oninput=()=>{step.caption=editor.value;};
    label.append(editor);
    notes.append(summary,title,explanation,practice,label);
    article.append(badge,replay,image,notes);
    output.append(article);
  });
}

const HELPERS={
  beginner:"One visible change and one thing to try.",
  advanced:"Compare details and check your technique."
};

export function setupTutor(play,clock,onGuide){
  $("pairCommand").textContent="python -m howd.service --guide-extension "+chrome.runtime.id+" --guide-calls 3";
  const hostedOrigin=chrome.runtime.getManifest().optional_host_permissions?.find(origin=>origin.startsWith("https://"));
  $("pairCommand").closest("details").hidden=!!hostedOrigin;
  let controller,version=0,rows=[],preview,generated=false,submitted=null;
  const notify=text=>$("guideStatus").textContent=text;
  const send=$("sendGuide");
  function offer(){
    $("teachOffer").hidden=!preview || generated;
  }
  function helper(){
    const on=$("teach").checked;
    $("teachHint").hidden=!on;
    $("teachHint").textContent=on ? HELPERS[$("level").value]+" Uses one request. Changing level requires a new explicit send. Includes a video lesson at your pace." : "";
  }
  function stopWaiting(){
    version++;
    controller?.abort();
    controller=null;
    send.disabled=!preview;
    $("cancelGuide").hidden=true;
  }
  function invalidate(){
    onGuide([]);
    generated=false;
    submitted=null;
    stopWaiting();
    $("lesson").replaceChildren();
    notify("");
    offer();
  }
  function settingsChanged(){
    helper();
    if(!preview) return;
    if($("lesson").childElementCount && (submitted?.teach || $("teach").checked)){
      stopWaiting();
      notify("Showing the previous guide. Send again to replace it.");
      return;
    }
    invalidate();
  }
  $("goal").oninput=$("level").onchange=settingsChanged;
  $("teach").onchange=()=>{helper(); if(preview) settingsChanged();};
  $("teachMe").onclick=()=>{
    $("tutor").scrollIntoView({block:"nearest"});
    $("teach").focus();
  };
  $("cancelGuide").onclick=()=>{
    invalidate();
    notify("Stopped waiting. A request already sent may still incur a charge.");
  };
  helper();
  offer();
  send.onclick=async()=>{
    const goal=$("goal").value.trim();
    if(!goal){$("goal").focus();notify("Describe what you want to learn first.");return;}
    if(!preview || controller) return;
    const teach=$("teach").checked, level=$("level").value;
    invalidate();
    const current=version;
    const task=controller=new AbortController();
    send.disabled=true;
    $("cancelGuide").hidden=false;
    notify("Connecting to the guide service…");
    try{
      const granted=await chrome.permissions.request({origins:[hostedOrigin || "http://127.0.0.1/*"]});
      if(current!==version) return;
      if(!granted){notify("Service access declined. Your clips are still available.");return;}
      notify(hostedOrigin ? "Preparing your guide. The first request may take a minute while the server wakes up." : "Asking OpenAI to compare the visible changes…");
      const response=await requestGuide(hostedOrigin,task.signal,guideBody(goal,level,rows.length,rgb(preview),teach));
      if(current!==version) return;
      if(!response.ok){
        if(teach && (response.status===400 || response.status===422)){
          notify("This guide service does not support teaching yet. Uncheck Explain while I watch and send again for the standard guide. Replay still works.");
          return;
        }
        if(response.status===502){
          const detail=await response.json().catch(()=>null);
          if(current!==version) return;
          const reason=detail?.error==="invalid_guide" ? "The AI response failed validation." :
            detail?.error==="provider_rejected" ? "OpenAI rejected the request. Contact the guide host." :
            "The AI provider is unavailable.";
          notify(reason+" Replay and save still work.");
          return;
        }
        if(response.status===429){
          const detail=await response.json().catch(()=>null);
          if(current!==version) return;
          const wait=retryWait(response);
          if(detail?.error==="ip_limit"){
            notify("This network has reached its hourly guide limit. Try again in "+wait+". People on the same Wi-Fi share this limit.");
            return;
          }
          if(detail?.error==="global_limit"){
            notify("Today’s demo guide limit has been reached. Try again in "+wait+".");
            return;
          }
          notify("The tutor call budget is used up.");
          return;
        }
        if(response.status===503){
          const detail=await response.json().catch(()=>null);
          if(current!==version) return;
          notify(detail?.error==="busy" ? "The guide service is busy. Try again in a few seconds." :
            "AI guides are paused. Replay and save still work.");
          return;
        }
        notify(({404:"Update HOW’D and check that the OpenAI guide service is deployed.",
          403:hostedOrigin ? "This guide service needs an update. Replay still works." : "Pair this extension ID with the tutor service."
          })[response.status] || "No valid guide returned. Review the matches below.");
        return;
      }
      const result=await response.json();
      if(current!==version) return;
      const steps=resolveSteps(result,rows);
      display(steps,play,clock,preview);
      submitted={teach,level,goal};
      generated=true;
      onGuide(steps,submitted);
      offer();
      notify(steps.length ? "AI picks in playback order · Use Play guided lesson above for all steps. Check each suggestion against the original." :
        "No clear match for that goal. Try a more specific region.");
    }catch(error){
      if(current===version) notify(error.name==="TimeoutError"?"Guide timed out. Check the service.":
        "Couldn’t load a guide. Check the guide service. Replay still works.");
    }finally{
      if(current===version){controller=null;send.disabled=false;$("cancelGuide").hidden=true;}
    }
  };
  return async function refresh(samples,events,clips,box){
    invalidate();
    preview=null;
    rows=[];
    send.disabled=true;
    $("comparison").replaceChildren();
    $("tutor").hidden=!samples?.frames.length || !clips?.some(c=>c.enabled) || !box;
    offer();
    if($("tutor").hidden) return;
    const selection=version;
    rows=comparisons(samples.frames,events,clips,box);
    if(!rows.length){notify("No complete before/after pair. Try another region or scan at normal speed.");return;}
    try{
      const canvas=await sheet(rows,box);
      if(selection!==version) return;
      preview=canvas;
      $("comparison").append(canvas);
      send.disabled=false;
      offer();
    }catch{
      if(selection===version) notify("Could not prepare this comparison.");
    }
  };
}
