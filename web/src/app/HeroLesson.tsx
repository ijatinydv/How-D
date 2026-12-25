"use client";

import { useEffect, useState } from "react";
import { getCatalog, loadLesson, type CatalogEntry } from "../lesson/load";
import type { Lesson } from "../lesson/types";
import Player from "../playback/Player";

const lessons = [
  ["portrait", "Art"],
  ["button", "Design"],
  ["equation", "Math"],
] as const;

export default function HeroLesson() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [selected, setSelected] = useState("portrait");
  const [lesson, setLesson] = useState<Lesson>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const entry = catalog.find(item => item.id === selected);

  useEffect(() => {
    let current = true;
    getCatalog().then(items => {
      if (!current) return;
      const available = items.filter(item => lessons.some(([id]) => id === item.id));
      if (!available.length) throw new Error();
      setCatalog(available);
      setSelected(previous => available.some(item => item.id === previous) ? previous : available[0].id);
      setError("");
    }).catch(() => {
      if (current) setError("The lesson could not be loaded. Check your connection and retry.");
    });
    return () => { current = false; };
  }, [retry]);

  useEffect(() => {
    if (!entry) return;
    let current = true;
    setLesson(undefined);
    loadLesson(entry.manifest).then(data => {
      if (data.id !== entry.id) throw new Error();
      if (current) setLesson(data);
    }).catch(() => {
      if (current) setError("This lesson could not be loaded. Try another recording or retry.");
    });
    return () => { current = false; };
  }, [entry]);

  return (
    <section className="hero-lesson" aria-label="Interactive lesson">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Click a detail on the finished frame. The lesson is assembled from the original recording.</p>
        <nav aria-label="Lesson categories" className="flex gap-1 rounded-xl border border-line bg-panel p-1">
          {lessons.map(([id, label]) => catalog.some(item => item.id === id) &&
            <button key={id} type="button" aria-pressed={selected === id} onClick={() => { setError(""); setSelected(id); }}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-accent">
              {label}
            </button>)}
        </nav>
      </div>
      {error ? <div className="rounded-2xl border border-line bg-panel px-5 py-10" role="alert">
        {error} <button className="underline" onClick={() => { setError(""); setRetry(n => n + 1); }}>Retry</button>
      </div> : lesson && entry
        ? <Player compact key={entry.manifest} lesson={lesson} title={entry.title} youtubeId={entry.youtubeId} />
        : <p role="status" className="rounded-2xl border border-line bg-panel px-5 py-16 text-muted">Loading the finished frame…</p>}
    </section>
  );
}
