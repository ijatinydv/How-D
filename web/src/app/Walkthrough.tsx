"use client";

import {useEffect, useRef, useState} from "react";

function clock(value: number) {
  return Math.floor(value / 60) + ":" + String(Math.floor(value % 60)).padStart(2,"0");
}

export default function Walkthrough() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing,setPlaying] = useState(false);
  const [time,setTime] = useState(0);
  const [duration,setDuration] = useState(0);
  const [failed,setFailed] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // A cached video or an immediate 404 can finish before hydration.
    if (video.error) { setFailed(true); return; }
    if (Number.isFinite(video.duration)) setDuration(video.duration);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => { if (reduced.matches) video.pause(); };
    if (!reduced.matches) video.play().catch(() => {});
    reduced.addEventListener("change",stop);
    return () => reduced.removeEventListener("change",stop);
  },[]);

  function toggle() {
    const video = ref.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => setFailed(true));
    else video.pause();
  }

  return <figure className="walkthrough">
    <div className="film-heading">
      <span><i aria-hidden="true"/>Chrome recording</span>
      <a href="https://www.youtube.com/watch?v=OnPZAq1hAj8&t=215s" target="_blank" rel="noopener noreferrer">Try this video ↗</a>
    </div>
    {failed ? <a className="film-fallback" href="/demo/">Open the interactive demo ↗</a> : <>
      <video ref={ref} src="/howd-in-action.mp4" poster="/howd-in-action.webp"
        muted playsInline loop preload="metadata" aria-label="HOW’D on a YouTube math tutorial"
        aria-describedby="film-description" onClick={toggle}
        onLoadedMetadata={e=>setDuration(e.currentTarget.duration)}
        onTimeUpdate={e=>setTime(e.currentTarget.currentTime)}
        onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
        onError={()=>setFailed(true)} />
      <div className="transport">
        <button type="button" aria-label={playing?"Pause walkthrough":"Play walkthrough"} onClick={toggle}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d={playing?"M4 3h4v14H4zM12 3h4v14h-4z":"M5 2l13 8L5 18z"}/>
          </svg>
        </button>
        <input type="range" min={0} max={duration || 1} step={0.05} value={time} aria-label="Walkthrough position"
          aria-valuetext={clock(time)} onChange={e=>{
            const t=e.currentTarget.valueAsNumber;
            if(ref.current && duration) ref.current.currentTime=t;
            setTime(t);
          }}/>
        <span>{clock(time)} / {clock(duration)}</span>
        <button type="button" aria-label="Expand walkthrough" onClick={()=>{
          const video=ref.current;
          if (!video) return;
          video.controls=true;
          const restore=()=>{if(!document.fullscreenElement){video.controls=false;document.removeEventListener("fullscreenchange",restore);}};
          document.addEventListener("fullscreenchange",restore);
          if(video.requestFullscreen) video.requestFullscreen().catch(restore);
          else {restore(); window.open(video.src,"_blank","noopener");}
        }}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg>
        </button>
      </div>
    </>}
    <figcaption id="film-description">
      <strong>Where did the −9 come from?</strong>
      <p>We paused at 3:35, selected the answer and replayed the teacher’s work. Scan time condensed.</p>
    </figcaption>
  </figure>;
}
