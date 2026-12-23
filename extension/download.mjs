import {webm} from "./webm.mjs";
// Only the two independently licensed Commons originals are eligible.
const originals=new Map([
  ["93lMLEuxSLk",["e/ee/Speedpainting_timelapse_Krita_2.8.webm","495b7143508d39ad223c14080baa113ead154321a4f5434fb5e83e8d13a7e17b"]],
  ["kgTkfebleCE",["e/ea/Krita_tech_demo_-_Transform_tool.webm","7bd25353874b184195ae1f2963967991896549460fb91ae980d6d572948f9204"]]
]);

function save(blob,name){
  const link=document.createElement("a");
  link.download=name;
  link.href=URL.createObjectURL(blob);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

function wait(video,event,signal){
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const done=()=>{
      video.removeEventListener(event,ready);
      video.removeEventListener("error",failed);
      signal.removeEventListener("abort",failed);
    };
    function ready(){done();resolve();}
    function failed(){done();reject(Error("Video interrupted"));}
    video.addEventListener(event,ready);
    video.addEventListener("error",failed);
    signal.addEventListener("abort",failed);
  });
}

async function render(blob,clips,id,notify,signal){
  const video=document.createElement("video");
  video.muted=true;
  const url=URL.createObjectURL(blob);
  const canvas=document.createElement("canvas");
  canvas.width=1280;
  canvas.height=760;
  const ctx=canvas.getContext("2d");
  const output=webm(canvas.width,canvas.height);
  let failure,elapsed=0;
  const encoder=new VideoEncoder({output:output.add,error:error=>{failure=error;}});
  try{
    encoder.configure({codec:"vp8",width:canvas.width,height:canvas.height,bitrate:3500000,framerate:25});
    video.src=url;
    await wait(video,"loadedmetadata",signal);
    ctx.fillStyle="#101114";
    ctx.fillRect(0,720,1280,40);
    ctx.fillStyle="white";
    ctx.font="18px sans-serif";
    ctx.fillText("HOW’D   ·   Edited excerpt   ·   David Revoy   ·   youtu.be/"+id+"   ·   creativecommons.org/licenses/by/3.0/",18,746);
    for(const [i,clip] of clips.entries()){
      notify("Preparing clip "+(i+1)+" of "+clips.length+"… Keep this window open.");
      if(clip.end<=clip.start) continue;
      const duration=Math.round((clip.end-clip.start)*1000);
      // Recover skipped samples on busy machines instead of losing a short clip.
      for(let offset=0;offset<duration;offset+=40){
        signal.throwIfAborted();
        if(failure || video.error) throw failure || Error("Video interrupted");
        const target=clip.start+offset/1000;
        if(!offset || Math.abs(video.currentTime-target)>.1 || video.currentTime>=clip.end){
          video.pause();
          const seeked=wait(video,"seeked",signal);
          video.currentTime=target;
          await seeked;
        }
        ctx.drawImage(video,0,0,1280,720);
        const frame=new VideoFrame(canvas,{timestamp:(elapsed+offset)*1000});
        try{encoder.encode(frame,{keyFrame:offset%4000===0});}finally{frame.close();}
        if(video.paused) await video.play();
        if(encoder.encodeQueueSize>8) await encoder.flush();
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,(target+.04-video.currentTime)*1000)));
      }
      video.pause();
      elapsed+=duration;
    }
    await encoder.flush();
    if(failure) throw failure;
    return output.finish(elapsed);
  }finally{
    video.pause();
    if(encoder.state!=="closed") encoder.close();
    URL.revokeObjectURL(url);
  }
}

export function setupDownloads(id,selected){
  const original=originals.get(id);
  if(!original) return ()=>{};
  const area=document.getElementById("downloads");
  area.hidden=false;
  const full=document.getElementById("full");
  const edited=document.getElementById("edited");
  const cancel=document.getElementById("cancelExport");
  const notify=text=>document.getElementById("exportStatus").textContent=text;
  let task,blob;
  function update(){
    edited.disabled=!!task || !selected().length;
    full.disabled=!!task;
    cancel.hidden=!task;
  }
  async function download(whole){
    const clips=selected().map(({start,end})=>({start,end}));
    task=new AbortController();
    update();
    const signal=AbortSignal.any([task.signal,AbortSignal.timeout(240000)]);
    try{
      if(!blob){
        notify("Fetching the licensed original from Wikimedia Commons…");
        const response=await fetch("https://upload.wikimedia.org/wikipedia/commons/"+original[0],
          {signal,credentials:"omit",referrerPolicy:"no-referrer"});
        if(!response.ok) throw Error("Source unavailable");
        const source=await response.blob();
        const hash=await crypto.subtle.digest("SHA-256",await source.arrayBuffer());
        const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
        if(digest!==original[1]) throw Error("Source changed");
        blob=source;
      }
      const file=whole ? blob : await render(blob,clips,id,notify,signal);
      signal.throwIfAborted();
      save(file,whole ? original[0].split("/").pop() : "HOWD-"+id+"-lesson.webm");
      notify("Download requested. Check Chrome downloads.");
    }catch(error){
      if(!signal.aborted) console.error(error);
      notify(task.signal.aborted ? "Download cancelled." : "Couldn’t prepare the video. Check your connection and retry, or use the source link in Credits.");
    }finally{
      task=null;
      update();
    }
  }
  full.onclick=()=>download(true);
  edited.onclick=()=>download(false);
  cancel.onclick=()=>task?.abort();
  window.addEventListener("pagehide",()=>task?.abort());
  update();
  return update;
}
