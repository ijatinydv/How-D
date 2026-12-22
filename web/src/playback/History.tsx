import {useEffect, useRef, useState} from "react";
import type {Canvas, Event, Media} from "../lesson/types";

export function moments(edits: Pick<Event,"startMs"|"endMs">[], duration: number) {
  const times = edits.map(e => Math.min(duration-1,e.endMs));
  times.push(Math.max(0,Math.min(...edits.map(e => e.startMs))-600));
  return [...new Set(times)].sort((a,b) => a-b);
}

export function History({media, box, times}: {media:Media; box:Canvas; times:number[]}) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
    delete target.dataset.frame;
    function paint(tile:HTMLCanvasElement) {
      ctx.drawImage(tile,x,y,w,h);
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
    <label className="absolute inset-x-2 top-full flex flex-wrap items-center gap-2 rounded-lg bg-black/90 p-2 text-xs text-white">
      {failed ? "Preview unavailable" : "Region history · composite"}
      <input type="range" aria-label="History frame" className="min-w-16 flex-1 accent-white"
        min={0} max={times.length-1} value={index} disabled={failed}
        aria-valuetext={(ms/1000).toFixed(2)+" seconds"}
        onChange={e=>setIndex(e.target.valueAsNumber)} />
      {(ms/1000).toFixed(2)}s
    </label>
  </>;
}
