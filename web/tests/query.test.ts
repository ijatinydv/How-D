import { describe, expect, it } from "vitest";
import type { Event, Lesson } from "../src/lesson/types";
import { buildIndex } from "../src/search/query";
import { playlist } from "../src/search/playlist";

function event(id: string, startMs: number, cells: number[], endMs = startMs + 100): Event {
  return { id, startMs, endMs, cells, kind: "edit", label: id, origin: "rule", reviewed: true, evidenceMs: [startMs], links: [] };
}
function lesson(events: Event[]): Lesson {
  return { version: 1, id: "test", category: "art", canvas: [0.1, 0.2, 0.8, 0.6], grid: { cols: 4, rows: 2 }, media: { src: "source.mp4", poster: "poster.webp", width: 100, height: 100, durationMs: 5000 }, events };
}

describe("spatial query", () => {
  it("finds separated changes at a selected detail and excludes distant edits", () => {
    const find = buildIndex(lesson([event("early", 100, [0]), event("late", 2000, [0]), event("distant", 3000, [7])]));
    expect(find([0.11, 0.21, 0.04, 0.04]).map(e => e.id)).toEqual(["early", "late"]);
    expect(find([0.5, 0.5, 0.04, 0.04])).toEqual([]);
  });
  it("clips to canvas and ignores selections outside it", () => {
    const find = buildIndex(lesson([event("edge", 100, [0])]));
    expect(find([0, 0, 0.11, 0.21]).map(e => e.id)).toEqual(["edge"]);
    expect(find([0, 0, 0.1, 0.2])).toEqual([]);
  });
  it("ranks a focused change above a broad change", () => {
    const find = buildIndex(lesson([event("broad", 100, [0, 2, 3, 4]), event("focused", 200, [0, 1])]));
    expect(find([0.1, 0.2, 0.4, 0.2]).map(e => e.id)).toEqual(["focused", "broad"]);
  });
});

describe("playlist", () => {
  it("pads, clamps, merges nearby ranges and preserves event ids", () => {
    expect(playlist([event("first", 100, [0], 200), event("second", 1050, [0], 1200), event("last", 4800, [0], 4950)], 5000)).toEqual([
      { startMs: 0, endMs: 1600, eventIds: ["first", "second"] },
      { startMs: 4200, endMs: 5000, eventIds: ["last"] },
    ]);
  });
  it("returns no clips for no events", () => expect(playlist([], 1000)).toEqual([]));
});

it("does not select the cell just beyond an exact decimal boundary", () => {
  const find = buildIndex(lesson([event("next", 200, [1])]));
  expect(find([0.1, 0.2, 0.2, 0.25])).toEqual([]);
});

it("keeps calibration marks separate, including exact gap handling", () => {
  const left = event("left", 3000, [0], 3200);
  const right = event("right", 14000, [7], 14200);
  const find = buildIndex(lesson([left, right]));
  expect(find([0.14, 0.22, 0.02, 0.02])).toEqual([left]);
  expect(find([0.81, 0.72, 0.02, 0.02])).toEqual([right]);
  expect(playlist([left, event("next",4550,[0])],20000)).toHaveLength(2);
});
