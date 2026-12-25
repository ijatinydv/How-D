"use client";

import { useEffect, useState } from "react";
import { getCatalog, loadLesson, type CatalogEntry } from "./lesson/load";
import type { Lesson } from "./lesson/types";
import {resolveYoutube} from "./lesson/youtube";
import Player from "./playback/Player";

const recordings = [
  {
    category:"Art", file:"inking", title:"How did they ink the lashes?",
    description:"At 7:30 we selected the upper lashes. Watch Quick scan find the strokes in the preceding minute.",
    source:"ZUzMB2T0yC4", time:437, credit:"FSI, Inking a Drawing", license:"", label:"Creative Commons",
  },
  {
    category:"Design", file:"gradient", title:"Where did that shine come from?",
    description:"At 7:15 we selected the pink insert. Quick scan took 38 seconds and found one clip. We cut one playback retry.",
    source:"0hfrKdCZ4eU", time:430, credit:"heathenX via Peppertop Comics", license:"by/4.0", label:"CC BY 4.0",
  },
  {
    category:"Math", file:"howd-in-action", title:"Where did the −9 come from?",
    description:"At 3:35 we selected the answer, chose the first of two matches and replayed the teacher’s work at half speed.",
    source:"OnPZAq1hAj8", time:207, credit:"James Sousa, Mathispower4u", license:"by-sa/3.0", label:"CC BY-SA 3.0",
  },
];

export default function Studio() {
  const [lessonLink,setLessonLink]=useState<boolean>();
  const [film,setFilm]=useState(recordings[0]);
  useEffect(()=>{
    setLessonLink(new URLSearchParams(window.location.search).has("lesson"));
  },[]);
  if(lessonLink) return <LessonStudio />;
  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4">
        <a href="/" aria-label="HOW’D home" className="flex items-center gap-2 text-[23px] sm:text-[28px] font-black tracking-[-.075em]">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 40 40" fill="none">
            <rect width="40" height="40" rx="12" fill="var(--color-accent)"/>
            <path stroke="var(--color-paper)" strokeWidth="2.2" d="M8 15V9h6m12 0h6v6M8 25v6h6m12 0h6v-6"/>
            <path fill="var(--color-paper)" d="M16 13v14l11-7z"/>
          </svg>HOW’D
        </a>
        <nav aria-label="Demo categories" className="order-last flex w-full gap-1 rounded-xl border border-line bg-panel p-1 sm:order-none sm:w-auto">
          {recordings.map(item=><button key={item.file} aria-pressed={film===item} onClick={()=>setFilm(item)}
            className="flex-1 rounded-lg px-4 py-2 text-sm font-semibold text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-accent sm:px-6">
            {item.category}
          </button>)}
        </nav>
        <a href="/howd-chrome.zip" download className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-paper">Download extension</a>
      </header>
      <section id="recordings" className="grid items-center gap-6 py-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] lg:gap-10 lg:py-12">
        <video key={film.file} ref={node=>{
          if(node && lessonLink===false && !matchMedia("(prefers-reduced-motion: reduce)").matches) node.play().catch(()=>{});
        }} aria-label={film.title} className="aspect-[43/30] w-full rounded-2xl border border-line bg-black" controls playsInline muted preload="none" poster={`/${film.file}.webp`} src={`/${film.file}.mp4`} />
        <div aria-live="polite" className="space-y-5">
          <p className="text-xs font-bold uppercase tracking-widest text-accent">Chrome extension / {film.category}</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{film.title}</h1>
          <p className="leading-relaxed">{film.description}</p>
          <a className="inline-block font-semibold text-accent hover:underline" href={`https://www.youtube.com/watch?v=${film.source}&t=${film.time}s`} target="_blank" rel="noopener noreferrer">Open the original tutorial ↗</a>
          <a href="/demo/?lesson=portrait" className="inline-flex rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:bg-raised">Try it yourself</a>
          <p className="text-sm text-muted">Watch the recording, then click a detail on the interactive lesson.</p>
          <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">Screen recording of HOW’D on an unindexed YouTube video. Cropped and captioned with scan time condensed.<br/>{film.credit} &middot; {film.license ? <a className="underline" href={`https://creativecommons.org/licenses/${film.license}/`}>{film.label}</a> : film.label}</p>
        </div>
      </section>
    </main>
  );
}

// Preserve explicit lesson links used by the indexed YouTube lookup and fixtures.
function LessonStudio() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [selected, setSelected] = useState("");
  const [lesson, setLesson] = useState<Lesson>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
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
    </main>
  );
}
