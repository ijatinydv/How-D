import type { Event } from "../lesson/types";

export interface Clip {
  startMs: number;
  endMs: number;
  eventIds: string[];
}

export function playlist(events: Event[], durationMs: number): Clip[] {
  const duration = Math.max(0, durationMs);
  const ranges = events.map(event => ({
    startMs: Math.max(0, event.startMs - 600),
    endMs: Math.min(duration, event.endMs + 400),
    id: event.id,
  })).filter(range => range.endMs > range.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs || a.id.localeCompare(b.id));
  const clips: Clip[] = [];
  for (const range of ranges) {
    const last = clips[clips.length - 1];
    if (last && range.startMs - last.endMs < 350) {
      last.endMs = Math.max(last.endMs, range.endMs);
      if (!last.eventIds.includes(range.id)) last.eventIds.push(range.id);
    } else {
      clips.push({ startMs: range.startMs, endMs: range.endMs, eventIds: [range.id] });
    }
  }
  return clips;
}
