import {useEffect, useRef, useState} from "react";
import type {Clip} from "../search/playlist";
import {connect, type Status} from "./youtube";

export function YoutubePanel({id,duration,clips,close}:{
  id:string; duration:number; clips:Clip[]; close:()=>void
}){
  const host=useRef<HTMLDivElement>(null);
  const connection=useRef<ReturnType<typeof connect> | null>(null);
  const [status,setStatus]=useState<Status>("loading");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const current=connect(host.current!,id,duration,clips,setStatus);
    connection.current=current;
    return current.dispose;
  },[id,duration,clips,attempt]);

  return <section className="mt-4 rounded-xl border border-line bg-panel p-3" aria-label="YouTube playback">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
      <strong>YouTube · {clips.length} selected</strong>
      <button className="underline" onClick={close}>Return to local player</button>
    </div>
    <div ref={host} hidden={status==="error"} className="aspect-video min-h-[200px] w-full bg-black" />
    <div aria-live="polite" className="mt-3 text-sm">
      {status==="loading" ? "Loading YouTube…" :
       status==="error" ? <p>Unable to play the matching video. Local playback is available.{" "}
         <button className="underline" onClick={()=>{setStatus("loading"); retry(n=>n+1);}}>Retry YouTube</button></p> :
       status==="playing" ? "Playing selected clips on YouTube" :
       <button className="rounded-lg bg-accent px-4 py-2 text-on-accent" onClick={()=>connection.current?.play()}>
         {status==="blocked" ? "Try YouTube play again" : status==="finished" ? "Replay on YouTube" :
          status==="paused" ? "Resume on YouTube" : "Play clips on YouTube"}
       </button>}
    </div>
  </section>;
}
