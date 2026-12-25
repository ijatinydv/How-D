import {capture} from "./source.mjs";
import {lesson,library,timeline,saveRecord,playbackTime,sourceTime} from "./library.mjs";
import {noteAt,sourceAt} from "./tutor.mjs";
import {holdAfter,replayStart,heldPart} from "./checkpoint.mjs";

const $=id=>document.getElementById(id);
const clock=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
const url=data=>"https://www.youtube.com/watch?v="+data.videoId+"&t="+Math.floor(data.clips[0].start)+"s";

export function setupViewer({id,tabId,source,start,stop,draft,teaching}){
  const dialog=$("viewer"),shelf=$("shelf"),screen=$("picture"),bar=$("scrub");
  const ctx=screen.getContext("2d");
  const video=document.createElement("video");
  video.muted=true;
  let data,track,epoch=0,at=0,playing=false,dragging=false,area,current,notes=null,shown=null,hiddenNotes=false,personalOn=false,hold=null;
  function note(text){$("watchStatus").textContent=text;}
  function clearTeach(){
    notes=shown=null;
    hiddenNotes=false;
    $("teachChrome").hidden=true;
    $("teachPanel").hidden=true;
    $("teachNotice").hidden=false;
    $("teachNotice").textContent=$("teachWhy").textContent=$("teachPractice").textContent="";
    $("teachLevel").textContent=$("teachCount").textContent=$("teachRange").textContent="";
    $("hideTeach").textContent="Hide notes";
  }
  function partAt(time){
    if(!track?.parts.length) return null;
    if(time>=track.length) return track.parts.at(-1);
    return track.parts.findLast(clip=>clip.offset<=time) || track.parts[0];
  }
  function viewPart(){
    return hold ? heldPart(hold,track) : partAt(at);
  }
  function displayTime(time){
    return playbackTime(data,time);
  }
  function markPart(part){
    if(!part) return;
    const button=$("chapters").children[(part.number-1)*part.repeat+part.pass-1];
    if(!button || button===current) return;
    current?.removeAttribute("aria-current");
    current=button;
    current.setAttribute("aria-current","true");
  }
  function clearHold(){
    hold=null;
    $("practiceHold").hidden=true;
    $("practiceHoldText").textContent="";
    $("continueLesson").hidden=false;
    $("replayStep").hidden=false;
    $("toggle").hidden=false;
  }
  function practiceText(chapter,final=false){
    const live=notes?.steps?.[chapter]?.step?.practice;
    if(live) return live;
    return "Ready for the next step?";
  }
  function showHold(part,final=false){
    const chapter=final ? data.clips.length-1 : part.chapter;
    hold=final ? {final:true,chapter,replayAt:replayStart(track,chapter),continueAt:track.length}
      : holdAfter(part,track);
    playing=false;
    release();
    $("practiceHold").hidden=false;
    $("practiceHoldText").textContent=practiceText(chapter,final);
    $("replayStep").hidden=false;
    $("continueLesson").hidden=final;
    $("toggle").hidden=!final;
    if(final){
      position(track.length);
      $("toggle").textContent="Play again";
    }else{
      position(hold.continueAt);
      $("toggle").textContent="Resume";
    }
    renderPersonalHud(viewPart(),final);
    markPart(viewPart());
    if(notes) renderTeach(sourceAt(track, hold?.final ? track.length : (viewPart()?.offset ?? at)),final);
    note(final?"Lesson complete. Try the last practice, then play again.":"Practice this step, then continue.");
  }
  function clearPersonal(){
    personalOn=false;
    clearHold();
    $("personalChrome").hidden=true;
    $("personalCaption").hidden=true;
    $("personalCaption").textContent="";
    $("personalPlayLevel").textContent=$("personalStep").textContent=$("personalPass").textContent="";
  }
  function renderPersonalHud(part,complete=false){
    if(!data?.personalized){clearPersonal();return;}
    $("personalChrome").hidden=false;
    const chapter=complete ? data.clips.length-1 : (part?.chapter ?? 0);
    const currentPart=complete ? track.parts.at(-1) : part;
    $("personalPlayLevel").textContent=notes?.level ? notes.level.toUpperCase() : "LESSON";
    $("personalStep").textContent="Step "+(chapter+1)+" of "+data.clips.length;
    $("personalPass").textContent=currentPart ? "Pass "+currentPart.pass+" of "+currentPart.repeat : "";
    const cue=personalOn && $("personalCaptions").checked ? currentPart?.cues?.[0]?.text : "";
    $("personalCaption").hidden=!cue;
    $("personalCaption").textContent=cue || "";
  }
  function renderTeach(time,complete=false){
    if(!notes){clearTeach();return;}
    $("teachChrome").hidden=false;
    $("teachPanel").hidden=hiddenNotes;
    $("hideTeach").textContent=hiddenNotes?"Show notes":"Hide notes";
    if(hiddenNotes) return;
    const part=data?.personalized ? (complete && !hold ? track.parts.at(-1) : viewPart()) : null;
    const currentNote=data?.personalized
      ? notes.steps[complete ? notes.steps.length-1 : (part?.chapter ?? 0)]
      : (complete ? notes.steps.at(-1) : noteAt(notes.steps,time));
    if(!currentNote){
      shown=null;
      $("teachNotice").hidden=false;
      $("teachNotice").textContent=$("teachWhy").textContent=$("teachPractice").textContent="";
      $("teachCount").textContent=$("teachRange").textContent="";
      return;
    }
    const key=(data?.personalized ? "p"+(part?.chapter ?? 0) : currentNote.clip.start)+":"+currentNote.step.row;
    if(shown?.key===key) return;
    shown={...currentNote,key};
    const index=data?.personalized
      ? (complete ? notes.steps.length-1 : (part?.chapter ?? 0))
      : notes.steps.findIndex(step=>step.clip.start===currentNote.clip.start && step.step.row===currentNote.step.row);
    $("teachLevel").textContent=notes.level.toUpperCase();
    $("teachCount").textContent="Step "+(index+1)+" of "+notes.steps.length;
    $("teachRange").textContent=clock(currentNote.clip.start)+" – "+clock(currentNote.clip.end);
    $("teachNotice").hidden=!!data?.personalized;
    $("teachNotice").textContent=data?.personalized ? "" : "Notice   "+currentNote.step.change;
    $("teachWhy").textContent="Why      "+currentNote.step.why;
    $("teachPractice").textContent=currentNote.step.practice;
  }
  function position(t){
    at=Math.min(track.length,Math.max(0,t));
    if(!dragging) bar.value=String(displayTime(at));
    $("elapsed").textContent=clock(displayTime(at))+" / "+clock(displayTime(track.length));
  }
  function release(){
    epoch++;
    video.srcObject?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
    area=null;
  }
  function checkpoint(clip){
    if(!dialog.open || !data?.personalized) return;
    showHold(clip,false);
  }
  function finishLesson(){
    if(!dialog.open) return;
    if(data?.personalized){showHold(track.parts.at(-1),true);return;}
    stopped(true);
  }
  function stopped(done){
    if(!dialog.open) return;
    playing=false;
    clearHold();
    $("toggle").textContent=done?"Play again":"Resume";
    if(done){
      position(track.length);
      if(data?.personalized) renderPersonalHud(track.parts.at(-1),true);
      if(notes) renderTeach(sourceAt(track,track.length),true);
    }
    release();
  }
  function pause(){
    if(!playing) return;
    stop();
    if(playing) stopped(false);
    note("Paused");
  }
  function sync(clip,time){
    if(!dialog.open || !playing) return;
    position(clip.offset+Math.max(0,Math.min(clip.end,time)-clip.start));
    if(data?.personalized) renderPersonalHud(clip);
    if(notes) renderTeach(time);
    const button=$("chapters").children[(clip.number-1)*clip.repeat+clip.pass-1];
    if(button!==current){
      current?.removeAttribute("aria-current");
      current=button;
      current.setAttribute("aria-current","true");
      const list=$("chapters");
      const delta=current.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(delta<0 || delta+current.offsetHeight>list.clientHeight) list.scrollTop+=delta;
    }
  }
  async function run(time){
    clearHold();
    pause();
    const parts=track.from(time>=track.length ? 0 : time);
    position(parts[0].offset);
    const startAt=time>=track.length ? 0 : time;
    if(data?.personalized) renderPersonalHud(partAt(startAt));
    if(notes) renderTeach(sourceAt(track, startAt));
    const token=++epoch;
    playing=true;
    $("toggle").textContent="Pause";
    note("Connecting to the original tab…");
    try{
      let state=await source("frame");
      for(let i=0;i<25 && (state.wait || state.hidden);i++){
        if(token!==epoch) return;
        await new Promise(resolve=>setTimeout(resolve,200));
        if(token!==epoch) return;
        state=await source("frame");
      }
      if(token!==epoch) return;
      if(!state.rect || state.hidden || !Number.isFinite(state.duration)){
        pause();note("Keep the whole video visible. Wait for ads or loading to finish, then resume.");return;
      }
      if(Math.abs(state.duration-data.duration)>1){
        pause();note("The source duration has changed. Scan this version again.");return;
      }
      area=state.rect;
      const stream=await capture(tabId);
      if(token!==epoch){stream.getTracks().forEach(t=>t.stop());return;}
      stream.getVideoTracks()[0].onended=()=>{
        if(token===epoch){pause();note("Tab capture ended. Reopen HOW’D from the video.");}
      };
      video.srcObject=stream;
      await video.play();
      if(token!==epoch) return;
      function draw(){
        if(token!==epoch) return;
        const [x,y,w,h]=area,W=video.videoWidth,H=video.videoHeight;
        if(W && H && video.readyState>=2){
          const height=Math.round(screen.width*h*H/(w*W));
          if(screen.height!==height) screen.height=height;
          ctx.drawImage(video,x*W,y*H,w*W,h*H,0,0,screen.width,height);
        }
        video.requestVideoFrameCallback(draw);
      }
      draw();
      start(parts,{rate:data.rate,zoom:data.zoom,box:data.box,personal:!!data.personalized});
    }catch{
      if(token===epoch){pause();note("Unable to mirror the tab. Reopen HOW’D on the original video or use YouTube replay.");}
    }
  }
  function open(record,saved=false,guideNotes=null){
    stop();
    data=record;
    track=timeline(record);
    notes=!saved && guideNotes?.steps?.length ? guideNotes : null;
    shown=null;
    hiddenNotes=false;
    $("hideTeach").textContent="Hide notes";
    personalOn=!!record.personalized;
    $("personalCaptions").checked=!!record.captions?.length;
    at=0;
    if(record.personalized) renderPersonalHud(timeline(record).parts[0]);
    else clearPersonal();
    clearHold();
    if(notes) renderTeach(notes.steps[0].clip.start);
    else clearTeach();
    $("viewerTitle").value=data.title;
    $("store").disabled=false;
    $("store").textContent=saved?"Save a copy":"Save tutorial";
    $("original").href=url(data);
    $("toggle").textContent="Play";
    $("chapters").replaceChildren();
    screen.height=450;
    position(0);
    bar.max=String(displayTime(track.length));
    bar.value="0";
    track.parts.forEach((clip,i)=>{
      const button=document.createElement("button");
      button.textContent=clock(displayTime(clip.offset))+"   ·   Clip "+clip.number+(clip.repeat>1?" / Pass "+clip.pass:"")+"   ·   "+clock(clip.start)+" – "+clock(clip.end);
      button.onclick=()=>run(track.parts[i].offset);
      $("chapters").append(button);
    });
    dialog.showModal();
    run(0);
  }
  function save(record){
    library(localStorage).save(record);
  }
  $("store").onclick=()=>{
    try{
      save(saveRecord({...data,title:$("viewerTitle").value},!data.personalized || $("personalCaptions").checked));
      $("store").textContent="Saved ✓";
      $("store").disabled=true;
    }catch{note("Enter a title and make sure local storage has space.");}
  };
  $("viewerTitle").oninput=()=>{$("store").disabled=false;$("store").textContent="Save a copy";};
  $("toggle").onclick=()=>playing?pause():run(at);
  $("continueLesson").onclick=()=>{if(hold && !hold.final) run(hold.continueAt);};
  $("replayStep").onclick=()=>{if(hold) run(hold.replayAt);};
  bar.oninput=()=>{
    dragging=true;
    $("elapsed").textContent=clock(Number(bar.value))+" / "+clock(displayTime(track.length));
  };
  bar.onchange=()=>{
    dragging=false;
    const next=sourceTime(data,Number(bar.value));
    if(data?.personalized) renderPersonalHud(partAt(next), next>=track.length);
    if(notes) renderTeach(sourceAt(track,next), next>=track.length);
    run(next);
  };
  $("personalCaptions").onchange=()=>{
    if(!data?.personalized) return;
    personalOn=true;
    renderPersonalHud(viewPart(), !!hold?.final || at>=track.length);
    $("store").disabled=false;
    $("store").textContent=data ? "Save a copy" : "Save tutorial";
  };
  $("hideTeach").onclick=()=>{
    hiddenNotes=!hiddenNotes;
    if(notes) renderTeach(sourceAt(track, viewPart()?.offset ?? at), !!hold?.final || at>=track.length);
  };
  dialog.onclose=()=>{
    pause();
    release();
    dragging=false;
    screen.height=450;
    data=track=current=null;
    $("chapters").replaceChildren();
    clearTeach();
    clearPersonal();
  };
  $("exitViewer").onclick=()=>dialog.close();
  $("original").onclick=pause;
  function render(){
    const list=$("saved");
    list.replaceChildren();
    const db=library(localStorage);
    for(const {key,data:record} of db.list()){
      const card=document.createElement("article");
      const heading=document.createElement("h3");
      heading.textContent=record?.title || "Unreadable tutorial";
      card.append(heading);
      if(record){
        const track=timeline(record);
        const info=document.createElement("p");
        info.textContent=clock(playbackTime(record,track.length))+" · "+track.parts.length+" segments · "+record.zoom+"× zoom";
        const link=document.createElement("a");
        link.href=url(record);
        link.target="_blank";
        link.rel="noreferrer";
        link.textContent="Open YouTube ↗";
        card.append(info,link);
        if(record.videoId===id && tabId){
          const watch=document.createElement("button");
          watch.textContent="Watch here";
          watch.className="primary";
          watch.onclick=()=>{shelf.close();open(record,true);};
          card.append(watch);
        }
      }
      const remove=document.createElement("button");
      remove.textContent="Delete";
      remove.onclick=()=>{
        if(remove.textContent==="Delete"){remove.textContent="Confirm delete";return;}
        db.remove(key);render();
      };
      card.append(remove);
      list.append(card);
    }
    if(!list.children.length) list.textContent="No saved tutorials yet. Choose clips and open Watch here to save one.";
  }
  $("library").onclick=()=>{
    if(dialog.open) return;
    stop();
    shelf.showModal();
    try{render();}catch{$("saved").textContent="Local storage is unavailable.";}
  };
  $("exitShelf").onclick=()=>shelf.close();
  function watch(guided){
    try{open(lesson(draft(guided)),false,guided ? teaching?.() : null);}
    catch{$("status").textContent="Choose valid clips from a recorded video to open the player.";}
  }
  function openPersonalized(record,guideNotes){
    try{open(lesson(record),false,guideNotes);}
    catch{$("status").textContent="This personalized lesson could not be opened. Watch guided lesson still works.";}
  }
  $("watch").onclick=()=>watch(false);
  $("watchGuide").onclick=()=>watch(true);
  window.addEventListener("pagehide",release);
  return {sync,stopped,note:text=>{if(dialog.open) note(text);},
    openPersonalized,
    checkpoint,finishLesson,
    close:()=>{release();if(dialog.open) dialog.close();}};
}
