import {useEffect, useRef, useState} from "react";
import type {Canvas, Event, Media} from "../lesson/types";

export function moments(edits: Pick<Event,"startMs"|"endMs">[], duration: number) {
  const times = edits.map(e => Math.min(duration-1,e.endMs));
  times.push(Math.max(0,Math.min(...edits.map(e => e.startMs))-600));
  return [...new Set(times)].sort((a,b) => a-b);
}

export function History({media, box, times}: {media:Media; box:Canvas; times:number[]}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const zoom = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<number, HTMLCanvasElement>());
  const [index,setIndex] = useState(0);
  const [failed,setFailed] = useState(false);
  const ms = times[index];

  useEffect(() => {
    const target = canvas.current!;
    const ctx = target.getContext("2d")!;
    const {width,height} = media;
    const x = Math.round(box[0]*width), y = Math.round(box[1]*height);
    const w = Math.round((box[0]+box[2])*width)-x;
    const h = Math.round((box[1]+box[3])*height)-y;
    ctx.clearRect(0,0,width,height);
    const detail = zoom.current!;
    detail.width = 0;
    delete target.dataset.frame;
    function paint(tile:HTMLCanvasElement) {
      ctx.drawImage(tile,x,y,w,h);
      detail.width = tile.width;
      detail.height = tile.height;
      detail.getContext("2d")!.drawImage(tile,0,0);
      target.dataset.frame = String(ms);
    }
    const saved = cache.current.get(ms);
    if (saved) return paint(saved);
    const video = document.createElement("video");
    video.muted = true;
    video.onerror = () => setFailed(true);
    video.onloadedmetadata = () => { video.currentTime = ms/1000; };
    video.onseeked = () => {
      const tile = document.createElement("canvas");
      const scale = Math.min(1,640/Math.max(w,h));
      tile.width = Math.max(1,Math.round(w*scale));
      tile.height = Math.max(1,Math.round(h*scale));
      tile.getContext("2d")!.drawImage(video,x,y,w,h,0,0,tile.width,tile.height);
      const frames = cache.current;
      if (frames.size >= 8) frames.delete(frames.keys().next().value!);
      frames.set(ms,tile);
      paint(tile);
    };
    video.src = media.src;
    return () => {
      video.onloadedmetadata = video.onseeked = video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
  },[ms,media,box]);

  return <>
    <canvas ref={canvas} width={media.width} height={media.height}
      aria-label="Historical crop" className="absolute inset-0 h-full w-full object-contain" />
    <div className="absolute inset-x-0 top-full flex h-28 items-center gap-3 bg-stage px-3 text-on-stage sm:gap-5 sm:px-5">
      <canvas ref={zoom} aria-label="Magnified detail" className="h-20 w-1/4 rounded-lg bg-panel object-contain"/>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
          <strong>{failed ? "Preview unavailable" : "Region history · composite"}</strong>
          <span className="font-mono text-accent">{(ms/1000).toFixed(2)}s</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <button aria-label="Previous frame" disabled={failed || !index} className="size-9 rounded-lg bg-raised text-xl text-ink" onClick={()=>setIndex(index-1)}>‹</button>
          <input type="range" aria-label="History frame" className="h-9 min-w-0 flex-1 accent-accent"
            min={0} max={times.length-1} value={index} disabled={failed}
            aria-valuetext={(ms/1000).toFixed(2)+" seconds"}
            onChange={e=>setIndex(e.target.valueAsNumber)} />
          <button aria-label="Next frame" disabled={failed || index===times.length-1} className="size-9 rounded-lg bg-raised text-xl text-ink" onClick={()=>setIndex(index+1)}>›</button>
        </div>
        <p className="text-center text-xs text-[#c5ccd6]" aria-live="polite">{index ? "Edit "+index+" of "+(times.length-1) : "Before the first edit"}</p>
      </div>
    </div>
  </>;
}
