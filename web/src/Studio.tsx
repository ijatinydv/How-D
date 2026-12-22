"use client";

import { useEffect, useState } from "react";
import { getCatalog, loadLesson, type CatalogEntry } from "./lesson/load";
import type { Lesson } from "./lesson/types";
import {resolveYoutube} from "./lesson/youtube";
import Player from "./playback/Player";

export default function Studio() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [selected, setSelected] = useState("");
  const [lesson, setLesson] = useState<Lesson>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [notice,setNotice] = useState("");
  function choose(id:string){
    setNotice("");
    if(id!==selected){
      setError("");
      setLesson(undefined);
      setSelected(id);
    }
  }
  const entry = catalog.find(item => item.id === selected);

  useEffect(() => {
    let current = true;
    getCatalog().then(items => {
      if (!current) return;
      if (!items.length) throw new Error();
      setCatalog(items);
      setSelected(previous => items.find(item => item.id === previous)?.id ??
        items.find(item => item.id !== "calibration")?.id ?? items[0].id);
    }).catch(() => {
      if (current) setError("No recordings available. Build a lesson package and refresh.");
    });
    return () => { current = false; };
  }, [retry]);

  useEffect(() => {
    if (!entry) return;
    let current = true;
    loadLesson(entry.manifest).then(data => {
      if (data.id !== entry.id) throw new Error();
      if (current) setLesson(data);
    }).catch(() => {
      if (current) setError("This lesson could not be loaded. Try another recording or retry.");
    });
    return () => { current = false; };
  }, [entry]);

  return (
    <main className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-14">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-5">
        <div className="flex items-center gap-2 text-[29px] font-black tracking-[-.075em]">
          <svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40" fill="none">
            <rect width="40" height="40" rx="12" fill="#5342d9"/>
            <path stroke="white" strokeWidth="2.2" d="M8 15V9h6m12 0h6v6M8 25v6h6m12 0h6v-6"/>
            <path fill="white" d="M16 13v14l11-7z"/>
          </svg>HOW’D
        </div>
        {catalog.length > 0 && <label className="flex items-center gap-3 text-sm">
          <span className="hidden text-muted sm:inline">Recording</span>
          <select value={selected} aria-label="Recording" className="max-w-56 rounded-lg border border-line bg-white px-3 py-2 font-semibold"
            onChange={e=>choose(e.target.value)}>
            {catalog.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>}
      </header>
      {!!catalog.length && <form className="mt-4 text-sm" onSubmit={e=>{
        e.preventDefault();
        const match=resolveYoutube(String(new FormData(e.currentTarget).get("link")),catalog);
        if(!match){
          setNotice("No indexed match. Use a YouTube watch or youtu.be link for a listed recording, or choose a local recording above.");
          return;
        }
        choose(match.id);
        setNotice("Matched "+match.title+". Select a detail, then choose Load YouTube.");
        e.currentTarget.reset();
      }}>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="youtube-link" className="font-semibold">YouTube link</label>
          <input id="youtube-link" name="link" inputMode="url" autoComplete="off" required
            className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2"
            placeholder="Paste an indexed video link" />
          <button className="rounded-lg bg-ink px-3 py-2 font-semibold text-white">Find lesson</button>
        </div>
        <p aria-live="polite" className="mt-1 text-xs text-muted">{notice ||
          (catalog.some(item=>item.youtubeId) ? "Only indexed videos are supported. Links are checked locally." :
          "No YouTube videos linked in this catalog. Explore a local recording above.")}</p>
      </form>}
      {error ? <div className="py-14" role="alert">{error} <button className="underline" onClick={() => {setError(""); setRetry(n => n+1);}}>Retry</button></div>
        : lesson && entry ? <Player youtubeId={entry.youtubeId} key={entry.manifest} lesson={lesson} title={entry.title} />
        : <p role="status" className="py-14">Loading recording…</p>}
    </main>
  );
}
