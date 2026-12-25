import { useEffect, useMemo, useRef, useState } from "react";
import type { Canvas, Lesson } from "../lesson/types";
import { withContext } from "../search/context";
import { buildIndex } from "../search/query";
import { playlist, type Clip } from "../search/playlist";
import { CanvasOverlay } from "../selection/CanvasOverlay";
import { YoutubePanel } from "./YoutubePanel";
import { Detail } from "./Detail";
import { History, moments } from "./History";
import { createController, type Playback } from "./controller";

function clock(ms: number) {
  const secs = Math.floor(ms / 1000);
  return [Math.floor(secs / 60), secs % 60].map(n => String(n).padStart(2, "0")).join(":");
}

const presets: Record<string, [string, Canvas][]> = {
  portrait: [["Eye", [.4,.43,.075,.08]], ["Smile", [.46,.62,.08,.06]], ["Hair", [.315,.19,.06,.12]]],
  equation: [["Solve x", [.07,.75,.18,.11]], ["Solve y", [.58,.75,.2,.11]], ["First row", [.07,.2,.32,.12]]],
  button: [["Button", [.235,.66,.28,.13]], ["Title", [.23,.455,.31,.057]], ["Footer", [.30,.80,.18,.05]]],
  calibration: [["Left mark",[.14,.3,.065,.065]],["Right mark",[.765,.58,.065,.065]]],
};

export default function Player({lesson, title, youtubeId, compact}: {lesson: Lesson; title: string; youtubeId?:string; compact?: boolean}) {
  const {media, events} = lesson;
  const video = useRef<HTMLVideoElement>(null);
  const controller = useRef<ReturnType<typeof createController> | null>(null);
  const [preview,setPreview] = useState<Canvas | null>(null);
  const [box, setBox] = useState<Canvas | null>(null);
  const [includeContext, setIncludeContext] = useState(true);
  const [showBase, setShowBase] = useState(false);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState<Playback>("idle");
  const [current, setCurrent] = useState(0);
  const [time, setTime] = useState(0);
  const [source, setSource] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [external,setExternal] = useState(false);
  const [history,setHistory] = useState(false);
  const [broken, setBroken] = useState(false);
  const [posterMissing, setPosterMissing] = useState(false);
  const find = useMemo(() => buildIndex(lesson), [lesson]);
  const hits = useMemo(() => box ? find(box) : [], [box, find]);
  const details = useMemo(() => hits.filter(edit => !edit.broad), [hits]);
  const hasBase = details.length > 0 && details.length < hits.length;
  const selected = hasBase && !showBase ? details : hits;
  const expanded = useMemo(() => withContext(lesson, selected), [lesson, selected]);
  const direct = useMemo(() => new Set(selected.map(event => event.id)), [selected]);
  const hasContext = expanded.length > selected.length;
  const visible = includeContext ? expanded : selected;
  const clips = useMemo(() => playlist(visible, media.durationMs), [visible, media.durationMs]);
  const included = useMemo(()=>clips.filter(c => !excluded.has(c.startMs)),[clips,excluded]);
  const enabledIds = new Set(included.flatMap(c => c.eventIds));
  const edits = selected.filter(e => enabledIds.has(e.id));
  const duration = included.reduce((sum, c) => sum + c.endMs - c.startMs, 0);
  const active = status === "playing" || status === "seeking";
  const selecting = status === "idle";
  const showPoster = selecting && !posterMissing;
  const activeClip = !source && !selecting ? included[current] : undefined;
  const byId = useMemo(() => new Map(events.map(e => [e.id,e])), [events]);

  const playingContext = activeClip?.eventIds.some(id => !direct.has(id));
  const step = activeClip?.eventIds.map(id=>byId.get(id)?.label).filter(Boolean).join(" · ");

  useEffect(() => {
    const ctrl = createController(video.current!, (state, index) => {
      setStatus(state);
      setCurrent(index);
    });
    controller.current = ctrl;
    return () => ctrl.stop();
  }, []);

  function reset() {
    setExternal(false);
    setHistory(false);
    controller.current?.stop();
    setStatus("idle");
    setTime(0);
    setSource(false);
    setCurrent(0);
  }

  function select(next: Canvas | null) {
    reset();
    setPreview(null);
    setBox(next);
    setShowBase(false);
    setIncludeContext(true);
    setExcluded(new Set());
  }

  function toggle(clip: Clip) {
    reset();
    const next = new Set(excluded);
    if (next.has(clip.startMs)) next.delete(clip.startMs);
    else next.add(clip.startMs);
    setExcluded(next);
  }

  function play(fromSource: boolean, index = 0, startMs = 0) {
    setExternal(false);
    setHistory(false);
    setSource(fromSource);
    video.current!.playbackRate = speed;
    if (fromSource) controller.current?.start([{startMs, endMs:media.durationMs, eventIds:[]}]);
    else controller.current?.start(included, index);
  }

  function mainAction() {
    if (status === "playing") controller.current?.pause();
    else if (status === "blocked" || status === "paused") controller.current?.resume();
    else play(source || !box);
  }

  const actionLabel = status === "seeking" ? "Seeking…" : active ? "Pause" :
    status === "paused" ? "Resume" : status === "blocked" ? "Try play again" :
    status === "finished" ? "Replay" : box ? "Play lesson" : "Play source";

  return (
    <section className="pb-10">
      <div className="my-5 flex flex-wrap items-end justify-between gap-2 lg:my-6">
        <div>
          <p className="mb-2 text-xs font-bold tracking-[.16em] text-accent uppercase">
            {lesson.id in presets ? "Synthetic demo" : "Recording"} · {clock(media.durationMs)}
          </p>
          {compact
            ? <h2 className="font-serif text-2xl tracking-[-.03em] sm:text-3xl">{title}</h2>
            : <h1 className="font-serif text-3xl tracking-[-.03em] sm:text-4xl">{title}</h1>}
        </div>
        <p className="text-sm text-muted">Click a detail or drag a box to trace its edits.</p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px]">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-line bg-stage shadow-xl">
            <div className={"relative aspect-video bg-black" + (history ? " mb-28" : "")}>
              <video ref={video} src={media.src} playsInline preload="metadata"
                aria-label="Original recording" className="absolute inset-0 h-full w-full"
                onError={() => { reset(); setBroken(true); }}
                onTimeUpdate={e => setTime(e.currentTarget.currentTime*1000)} />
              {showPoster && <img alt="Finished frame" width={media.width} height={media.height} className="absolute inset-0 h-full w-full object-contain"
                src={media.poster} onError={() => setPosterMissing(true)} />}
              {history && box && showPoster ?
                <History box={box} media={media} times={moments(edits,media.durationMs)} /> :
                <CanvasOverlay lesson={lesson} box={playingContext || source ? null : box ?? preview} onSelect={select} />}
            </div>
            <div className="px-3 py-4 text-on-stage sm:px-5">
              {activeClip && <div className="mb-3 flex items-center gap-3 text-sm" aria-live="polite">
                <strong className="shrink-0 rounded-md bg-accent/10 px-2 py-1 font-mono text-xs text-accent">
                  {status==="finished" ? "Done" : (current+1)+" / "+included.length}
                </strong>
                <span>{step}</span>
              </div>}
              <div aria-label="Matching moments on source timeline" className="relative mb-4 h-1.5 rounded bg-white/20">
                {(box ? included : playlist(events,media.durationMs)).map(c => <span key={c.startMs}
                  className="absolute h-full min-w-0.5 rounded bg-accent"
                  style={{left:100*c.startMs/media.durationMs+"%",width:100*(c.endMs-c.startMs)/media.durationMs+"%"}} />)}
                {!selecting && <span className="absolute -top-1 h-3.5 w-1 rounded bg-white" style={{left:100*time/media.durationMs+"%"}}/>}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <button className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-on-accent hover:bg-accent/85"
                  onClick={mainAction} disabled={broken || status === "seeking" || (selecting && !!box && !included.length)}>
                  <span aria-hidden="true">{active ? "Ⅱ" : "▶"} </span>{actionLabel}
                </button>
                <span className="font-mono text-xs">{clock(selecting ? 0 : time)} / {clock(media.durationMs)}</span>
                <select className="ml-auto rounded-md bg-white/10 px-2 py-1 text-sm" value={speed} aria-label="Playback speed"
                  onChange={e => {const rate = Number(e.target.value); setSpeed(rate); video.current!.playbackRate = rate;}}>
                  {[0.5,1,1.5].map(n => <option className="text-ink" key={n} value={n}>{n}×</option>)}
                </select>
                {!!edits.length && !posterMissing && !broken &&
                  <button aria-pressed={history} className="flex items-center justify-center gap-2 rounded-lg border border-accent/40 px-3 py-2 text-sm font-medium text-accent hover:bg-accent/10 aria-pressed:bg-accent/10 max-sm:w-full"
                    onClick={() => {reset(); setHistory(!history);}}>
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l4 2"/>
                    </svg>
                    {history ? "Close history" : "Region history"}
                  </button>}
                {!selecting && <button className="rounded-lg bg-white/10 px-3 py-2 text-sm" onClick={reset}>Final frame</button>}
              </div>
            </div>
          </div>
          {(broken || posterMissing || status === "blocked") && <p role="alert" className="mt-3 text-sm">
            {broken ? "Video unavailable." : posterMissing ? "Final frame unavailable." : "Playback was blocked. Press Try play again."}
            {(broken || posterMissing) && <button className="ml-2 underline" onClick={() => {setBroken(false); setPosterMissing(false); video.current?.load();}}>Retry</button>}
          </p>}
          {box && <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {presets[lesson.id]?.map(([name,region]) => <button key={name} aria-pressed={box === region}
              className="rounded-full border border-line bg-panel px-4 py-2 font-semibold hover:bg-raised aria-pressed:border-accent aria-pressed:text-accent"
              onClick={() => select(region)}>{name}</button>)}
            {box && <button onClick={() => select(null)} className="ml-auto p-2 text-muted underline">Clear selection</button>}
          </div>}
          {youtubeId && included.length>0 && (external ?
            <YoutubePanel id={youtubeId} duration={media.durationMs} clips={included} close={reset} /> :
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel p-3">
              <button className="rounded-lg border border-line px-3 py-2 text-sm font-semibold"
                onClick={()=>{reset(); setExternal(true);}}>Load YouTube</button>
              <p className="flex-1 text-xs text-muted">Connects to YouTube and shares browser data. Clip timing may vary.</p>
            </div>)}
        </div>
        <aside className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold tracking-[-.04em]">{box ? "Your lesson" : "How’d they do that?"}</h2>
            {box && !posterMissing && <Detail media={media} box={box}/>}
          </div>
          <p aria-live="polite" className="mt-2 text-sm leading-relaxed text-muted">
            {!box ? "Select part of the finished frame to replay the moments that made it." : !clips.length ? "No edits here. Try a larger area." :
            included.length + " of " + clips.length + " clips · " + (duration/1000).toFixed(1) + "s selected"}
          </p>
          {!box ? <>
            {presets[lesson.id] && <div className="mt-6 space-y-2">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[.16em] text-accent">Try a detail</p>
              {presets[lesson.id].map(([name,region])=>
                <button key={name} aria-label={name}
                  onMouseEnter={()=>setPreview(region)} onMouseLeave={()=>setPreview(null)}
                  onFocus={()=>setPreview(region)} onBlur={()=>setPreview(null)}
                  onClick={()=>select(region)}
                  className="group flex w-full items-center gap-4 rounded-xl border border-line bg-raised/60 p-2.5 text-left text-base font-semibold hover:border-accent/70 hover:bg-raised">
                  {!posterMissing && <Detail media={media} box={region}/>}
                  {name}
                  <svg aria-hidden="true" className="ml-auto mr-2 text-muted group-hover:text-accent" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>
                </button>)}
            </div>}
            <div className="mt-6 flex items-start gap-3 rounded-xl bg-accent/5 p-4 text-sm leading-relaxed">
              <svg aria-hidden="true" className="mt-1 shrink-0 text-accent" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M3 8V3h5m8 0h5v5M3 16v5h5m3-10 4 11 2-5 5-2z"/>
              </svg>
              <div><p className="font-semibold text-accent">Make your own selection</p>
                <p className="mt-1 text-muted">Drag over any detail, then use Region history to see it change.</p>
              </div>
            </div>
          </> : <>
            {!!clips.length && <div className="mt-3 flex items-center gap-3 text-xs text-muted">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent" style={{width:100*duration/media.durationMs+"%"}}/>
              </div>
              <span>{(duration/1000).toFixed(1)}s of {media.durationMs/1000}s</span>
            </div>}
            {hasContext && <button aria-pressed={includeContext}
              className="mt-3 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent"
              onClick={() => {reset(); setIncludeContext(!includeContext);}}>
              {includeContext ? "Hide" : "Show"} {lesson.category === "math_board" ? "previous steps" : "related controls"}
            </button>}
            {hasBase && <button className="mt-3 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent hover:bg-raised"
              onClick={() => {reset(); setShowBase(!showBase);}}>
              {showBase ? "Hide base layers" : "Show base layers"} ({hits.length - details.length})
            </button>}
            <div className="mt-4 max-h-80 divide-y divide-line overflow-auto">
              {clips.map((clip,i) => {
                const edits = clip.eventIds.map(id => byId.get(id)!);
                const prerequisite = edits.find(edit => !direct.has(edit.id));
                const label = [...new Set(edits.map(edit => edit.label))].join(" · ");
                const credit = edits.every(edit => edit.reviewed)
                  ? (edits.every(edit => edit.origin === "model") ? "AI" :
                     edits.every(edit => edit.origin === "author") ? "Author" : "Mixed") + " · reviewed"
                  : "Detected";
                const enabled = !excluded.has(clip.startMs);
                return <div key={clip.startMs} className="flex items-center gap-3 py-3 has-[button[aria-current=true]]:bg-accent/5">
                  <input type="checkbox" className="size-5 shrink-0 accent-accent" aria-label={"Include clip "+(i+1)}
                    checked={enabled} onChange={() => toggle(clip)} />
                  <button className="min-w-0 flex-1 text-left text-sm font-semibold hover:text-accent aria-current:text-accent"
                    aria-current={activeClip === clip} disabled={!enabled || broken} onClick={() => play(false,included.indexOf(clip))}>
                    {prerequisite && <span className="mb-1 block text-xs font-bold text-accent">
                      {prerequisite.kind === "control" ? "Panel setting" :
                        prerequisite.boardRole === "operation" ? "Operation" : "Previous equation"}
                    </span>}
                    {edits.map(edit => edit.thumbnail && <img key={edit.id} alt="Original board notation"
                      className="my-1 max-h-11 max-w-full rounded object-contain" src={edit.thumbnail} />)}
                    {label === "Visible canvas change" ? "Edit "+String(i+1).padStart(2,"0") : label}
                    <span className="block text-xs font-normal text-muted">{((clip.endMs-clip.startMs)/1000).toFixed(1)}s · {credit}</span>
                  </button>
                  <button disabled={broken} title="Watch from here in source" aria-label={"Source at "+clock(clip.startMs)}
                    className="rounded-md bg-stage px-2 py-1 font-mono text-xs text-accent hover:bg-raised"
                    onClick={() => play(true,0,clip.startMs)}>{clock(clip.startMs)} ↗</button>
                </div>;
              })}
            </div>
            <button className="mt-4 w-full rounded-xl bg-accent px-3 py-3 text-sm font-bold text-on-accent hover:bg-accent/85"
              disabled={!included.length || broken} onClick={() => play(false)}>Play selected clips</button>
          </>}
          <p className="mt-4 hidden sm:block border-t border-line pt-4 text-xs leading-relaxed text-muted">Focus the frame and use arrow keys to move your selection. Hold Shift to resize.</p>
        </aside>
      </div>
    </section>
  );
}
