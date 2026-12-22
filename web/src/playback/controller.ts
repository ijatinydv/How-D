import type { Clip } from "../search/playlist";

export type Playback = "idle" | "seeking" | "playing" | "paused" | "blocked" | "finished" | "failed";

export function createController(video: HTMLVideoElement, update: (state: Playback, index: number) => void) {
  let clips: Clip[] = [];
  let index = 0;
  let session: AbortController | undefined;
  let frame: number | undefined;

  function stop() {
    session?.abort();
    session = undefined;
    if (frame !== undefined) video.cancelVideoFrameCallback(frame);
    frame = undefined;
    video.pause();
  }

  function resume() {
    stop();
    const clip = clips[index];
    if (!clip) return;
    const {signal} = session = new AbortController();
    const advance = () => {
      if (signal.aborted) return;
      if (index + 1 < clips.length) start(clips, index + 1);
      else {
        stop();
        update("finished", index);
      }
    };
    function tick() {
      if (signal.aborted) return;
      if (video.currentTime * 1000 >= clip.endMs) advance();
      else if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(tick);
    }
    video.addEventListener("ended", advance, { signal });
    video.addEventListener("timeupdate", () => {
      if (video.currentTime * 1000 >= clip.endMs) advance();
    }, {signal});
    update("playing", index);
    video.play().catch(() => {
      if (signal.aborted) return;
      stop();
      update("blocked", index);
    });
    if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(tick);
  }

  function start(next: Clip[], position = 0) {
    stop();
    clips = next;
    index = position;
    if (!clips[index]) return;
    const {signal} = session = new AbortController();
    update("seeking", index);
    function seek() {
      video.addEventListener("seeked", () => {
        if (!video.seeking && !signal.aborted) resume();
      }, {signal});
      video.currentTime = clips[index].startMs / 1000;
    }
    if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true, signal });
  }

  function pause() {
    stop();
    update("paused", index);
  }

  return {start, pause, resume, stop};
}
