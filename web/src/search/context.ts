import type { Event, Lesson } from "../lesson/types";

/** Add reviewed, explicitly verified prerequisites to direct spatial hits. */
export function withContext(lesson: Lesson, hits: Event[]): Event[] {
  const byId = new Map(lesson.events.map(event => [event.id, event]));
  const selected = new Map<string, Event>();
  const queue: Array<{ event: Event; depth: number }> = [];
  for (const hit of hits) {
    const event = byId.get(hit.id);
    if (event && !selected.has(event.id)) {
      selected.set(event.id, event);
      queue.push({ event, depth: 0 });
    }
  }
  let traversed = 0;
  for (let i = 0; i < queue.length && traversed < 12; i++) {
    const { event, depth } = queue[i];
    if (!event.reviewed || (depth >= 2 && lesson.category !== "math_board")) continue;
    for (const link of event.links) {
      if (link.relation !== "verified_context" || link.origin !== "author") continue;
      const target = byId.get(link.targetId);
      if (!target?.reviewed || target.startMs >= event.startMs || selected.has(target.id)) continue;
      traversed++;
      selected.set(target.id, target);
      queue.push({ event: target, depth: depth + 1 });
      if (traversed >= 12) break;
    }
  }
  return [...selected.values()].sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}
