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
  const [showFilm,setShowFilm] = useState(false);
  const [links, setLinks] = useState(false);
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
  const listed = catalog.filter(item => item.id !== "calibration" || item.id === selected);

  useEffect(() => {
    let current = true;
    getCatalog().then(items => {
      if (!current) return;
      if (!items.length) throw new Error();
      setCatalog(items);
      const requested = new URLSearchParams(window.location.search).get("lesson");
      setSelected(previous => items.find(item => item.id === (previous || requested))?.id ??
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
    <main className="mx-auto max-w-[1440px] px-3 sm:px-7 lg:px-12">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 sm:py-4">
        <a href="/" aria-label="HOW’D home" className="flex items-center gap-2 text-[23px] sm:text-[28px] font-black tracking-[-.075em]">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 40 40" fill="none">
            <rect width="40" height="40" rx="12" fill="var(--color-accent)"/>
            <path stroke="var(--color-paper)" strokeWidth="2.2" d="M8 15V9h6m12 0h6v6M8 25v6h6m12 0h6v-6"/>
            <path fill="var(--color-paper)" d="M16 13v14l11-7z"/>
          </svg>HOW’D
        </a>
        {catalog.some(item=>["portrait","button","equation"].includes(item.id)) && <nav aria-label="Demo categories" className="order-last flex w-full justify-center gap-1 rounded-xl border border-line bg-panel p-1 sm:order-none sm:w-auto">
          {([["portrait","Art","M4 20l4-1L21 6l-3-3L5 16zM14 7l3 3"],
             ["button","Design","M3 4h18v16H3zM3 9h18M9 9v11"],
             ["equation","Math","M18 4H6l8 8-8 8h12"]] as const).map(([id,label,path])=>
            catalog.some(item=>item.id===id) && <button key={id} aria-pressed={selected===id}
              onClick={()=>choose(id)}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-accent lg:px-5">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d={path}/></svg>
              {label}
            </button>)}
        </nav>}
        {catalog.length > 0 && <div className="flex items-center gap-2"><label className="flex items-center gap-3 text-sm">

          <select value={selected} aria-label="Recording" className="max-w-[40vw] sm:max-w-44 rounded-lg border border-line bg-paper px-1.5 py-2 text-xs font-semibold sm:px-3 sm:text-sm"
            onChange={e=>choose(e.target.value)}>
            {listed.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
          <button aria-expanded={links} aria-controls="links" aria-label="YouTube" onClick={()=>setLinks(!links)}
            className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium hover:bg-raised aria-expanded:text-accent">
            <svg width="20" height="16" aria-hidden="true" viewBox="0 0 20 16"><rect x="0" y="1" width="20" height="14" rx="4" fill="currentColor"/><path d="M8 5v6l5-3z" fill="var(--color-paper)"/></svg>
            <span className="hidden lg:block">YouTube</span>
          </button></div>}
      </header>
      {!!catalog.length && <form hidden={!links} id="links" className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm" onSubmit={e=>{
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
            className="min-w-32 flex-1 rounded-lg border border-line bg-paper px-3 py-2"
            placeholder="Paste an indexed video link" />
          <button className="rounded-lg bg-accent px-3 py-2 font-semibold text-paper">Find lesson</button>
        </div>
        <p aria-live="polite" className="mt-1 text-xs text-muted">{notice ||
          (catalog.some(item=>item.youtubeId) ? "Only indexed videos are supported. Links are checked locally." :
          "No YouTube videos linked in this catalog. Explore a local recording above.")}</p>
      </form>}
      {error ? <div className="py-14" role="alert">{error} <button className="underline" onClick={() => {setError(""); setRetry(n => n+1);}}>Retry</button></div>
        : lesson && entry ? <Player youtubeId={entry.youtubeId} key={entry.manifest} lesson={lesson} title={entry.title} />
        : <p role="status" className="py-14">Loading recording…</p>}
      <section aria-labelledby="gradient-title" className="my-8 grid items-center gap-6 rounded-2xl border border-line bg-panel p-4 sm:p-6 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-xs font-bold tracking-widest text-accent">CHROME RECORDING / DESIGN</p>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl" id="gradient-title">Where did that shine come from?</h2>
          <p className="text-sm leading-relaxed">We paused an unindexed Inkscape tutorial at 7:15 and selected the pink insert. Quick scan suggested one clip. Watch the white shape turn glossy in the original footage.</p>
          <p className="text-sm text-muted">The last minute took 38 seconds to scan at double speed. This silent edit skips the wait and one automatic playback retry.</p>
          <p className="text-xs text-muted">Cropped and captioned from <a className="underline" href="https://www.youtube.com/watch?v=0hfrKdCZ4eU&amp;t=430s">heathenX, episode 017 via Peppertop Comics</a> &middot; <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>
        </div>
        {showFilm ? <video autoPlay aria-label="HOW’D finds the gradient edit in Inkscape" className="w-full rounded-xl border border-line" width="860" height="600" controls playsInline muted preload="none" poster="/gradient.webp" src="/gradient.mp4" /> :
          <button onClick={()=>setShowFilm(true)} className="relative overflow-hidden rounded-xl border border-line hover:border-accent">
            <img alt="" width="860" height="600" className="w-full" src="/gradient.webp" loading="lazy" />
            <span className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-5 py-3 font-semibold text-paper">▶ Watch the design test</span>
          </button>}
      </section>
    </main>
  );
}
