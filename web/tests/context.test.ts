import { describe, expect, it } from "vitest";
import type { Event, Lesson, Link } from "../src/lesson/types";
import { withContext } from "../src/search/context";

function event(id: string, startMs: number, links: Link[] = []): Event {
  return { id, startMs, endMs: startMs + 100, cells: [0], kind: "edit", label: id, origin: "rule", reviewed: true, evidenceMs: [startMs], links };
}
function link(targetId: string, relation: Link["relation"] = "verified_context"): Link {
  return { targetId, relation, evidenceMs: 1, origin: "author" };
}
function lesson(events: Event[]): Lesson {
  return { version: 1, id: "test", category: "ui", canvas: [0, 0, 1, 1], grid: { cols: 1, rows: 1 }, media: { src: "source.mp4", poster: "poster.webp", width: 100, height: 100, durationMs: 5000 }, events };
}

describe("verified context", () => {
  it("adds earlier verified links up to two hops in source order", () => {
    const events = [event("root", 400, [link("middle"), link("possible", "possible_context"), link("future")]), event("middle", 300, [link("prior")]), event("prior", 200, [link("tooDeep")]), event("tooDeep", 100), event("possible", 150), event("future", 450)];
    expect(withContext(lesson(events), [events[0]]).map(e => e.id)).toEqual(["prior", "middle", "root"]);
  });
  it("deduplicates context shared by direct hits", () => {
    const events = [event("one", 300, [link("shared")]), event("two", 400, [link("shared")]), event("shared", 100)];
    expect(withContext(lesson(events), events.slice(0, 2)).map(e => e.id)).toEqual(["shared", "one", "two"]);
  });
});

it("traverses a diamond once and drops missing or circular references", () => {
  const root = event("root", 400, [link("a"),link("b"),link("absent")]);
  const a = event("a", 300, [link("shared")]);
  const b = event("b", 200, [link("shared")]);
  const shared = event("shared", 100, [link("root")]);
  expect(withContext(lesson([root,a,b,shared]), [root,root]).map(e=>e.id))
    .toEqual(["shared","b","a","root"]);
});

it("refuses unreviewed or machine-verified control links", () => {
  const root = event("root", 500, [link("raw"),{...link("claimed"),origin:"model"}]);
  const raw = {...event("raw", 100), reviewed:false};
  expect(withContext(lesson([root,raw,event("claimed", 200)]), [root])).toEqual([root]);
});

it("counts unique dependencies toward the limit, preserving direct hits", () => {
  const earlier = Array.from({length:14}, (_,i) => event(String(i),100+i));
  const root = event("root", 400, [link("0"),...earlier.map(e=>link(e.id))]);
  expect(withContext(lesson([root,...earlier]),[root])).toHaveLength(13);
});

it("includes the full verified derivation on a math board", () => {
  const events = Array.from({length:5},(_,i)=>event(String(i),100*i+10,i ? [link(String(i-1))] : []));
  const board: Lesson = {...lesson(events),category:"math_board"};
  expect(withContext(board,[events[4]])).toEqual(events);
});
