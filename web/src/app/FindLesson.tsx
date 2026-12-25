"use client";

import {useState} from "react";
import {getCatalog} from "../lesson/load";
import {youtubeId} from "../lesson/youtube";

const examples:Record<string,{time:number;tip:string}>={
  "93lMLEuxSLk":{time:145,tip:"Pause at 2:25, select the glowing window and look for the edit near 1:39."},
  "kgTkfebleCE":{time:84,tip:"Pause at 1:24 and select the raised forearm."}
};

export default function FindLesson(){
  const [result,setResult]=useState("");
  const example=examples[result];
  const [busy,setBusy]=useState(false);
  return <section id="youtube" className="lookup">
    <div>
      <h2 className="text-xl font-semibold tracking-tight">Have a YouTube tutorial?</h2>
      <p className="mt-1 text-sm text-muted">Check for a ready-made lesson or trace it with Chrome.</p>
      <a className="mt-2 inline-block text-sm text-accent underline underline-offset-4" href="https://www.youtube.com/watch?v=93lMLEuxSLk&t=145s" target="_blank" rel="noopener noreferrer">Try David Revoy’s indexed painting at 2:25 ↗</a>
      <p className="mt-1 text-xs text-muted">In the extension, choose Use current frame and select the glowing window.</p>
    </div>
    <form className="min-w-0" onSubmit={async e=>{
      e.preventDefault();
      const id=youtubeId(String(new FormData(e.currentTarget).get("link")));
      if(!id){setResult("invalid"); return;}
      setBusy(true);
      try{
        const match=(await getCatalog()).find(entry=>entry.youtubeId===id);
        if(match) window.location.assign("/demo/?lesson="+encodeURIComponent(match.id));
        else setResult(id);
      }catch{setResult("offline");}
      finally{setBusy(false);}
    }}>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper p-1.5 focus-within:border-accent">
        <svg className="ml-2 shrink-0" aria-hidden="true" width="22" height="17" viewBox="0 0 22 17"><rect width="22" height="17" rx="5" fill="#ff4d55"/><path fill="white" d="M9 5v7l6-3.5z"/></svg>
        <input required name="link" inputMode="url" autoComplete="off" readOnly={busy} onChange={()=>setResult("")}
          aria-label="YouTube link" placeholder="Paste a YouTube link" className="min-w-0 flex-1 bg-transparent py-2 text-sm focus-visible:outline-none"/>
        <button disabled={busy} className="rounded-lg bg-ink px-3 py-3 text-sm font-semibold text-panel hover:bg-accent hover:text-on-accent">{busy?"Checking…":"Find lesson"}</button>
      </div>
      <div aria-live="polite" className="text-sm leading-relaxed text-muted">
        {result && <p className="mt-3">{result==="invalid" ? "Use an https://www.youtube.com/watch?v= or https://youtu.be/ link." :
          result==="offline" ? "The catalog couldn’t load. Check your connection and retry." :
          example ? <>Full index included in the Chrome ZIP. <a className="text-accent underline" target="_blank" rel="noopener noreferrer" href={"https://www.youtube.com/watch?v="+result+"&t="+example.time+"s"}>Open on YouTube ↗</a> {example.tip} Choose Use current frame in HOW’D.</> :
          <>No ready-made lesson yet. <a className="text-accent underline" href={"https://www.youtube.com/watch?v="+result} target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a> and pause on the detail. Open HOW’D and choose Quick scan or Scan from start.</>}</p>}
      </div>
    </form>
  </section>;
}
