import type { Canvas, Event, Lesson } from "../lesson/types";

/** Build a reusable cell posting index for selections on the source frame. */
export function buildIndex(lesson: Lesson): (box: Canvas) => Event[] {
  const postings = new Map<number, Event[]>();
  for (const event of lesson.events) {
    for (const cell of new Set(event.cells)) {
      const list = postings.get(cell) ?? [];
      list.push(event);
      postings.set(cell, list);
    }
  }

  return (box: Canvas): Event[] => {
    const [cx, cy, cw, ch] = lesson.canvas;
    const [x, y, w, h] = box;
    const left = Math.max(cx, x);
    const top = Math.max(cy, y);
    const right = Math.min(cx + cw, x + w);
    const bottom = Math.min(cy + ch, y + h);
    if (![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top || cw <= 0 || ch <= 0 || w <= 0 || h <= 0) return [];

    const { cols, rows } = lesson.grid;
    // Round only floating point noise at half-open grid boundaries.
    const epsilon = Number.EPSILON * 16 * Math.max(cols, rows);
    const firstCol = Math.max(0, Math.floor(((left - cx) / cw) * cols + epsilon));
    const lastCol = Math.min(cols - 1, Math.ceil(((right - cx) / cw) * cols - epsilon) - 1);
    const firstRow = Math.max(0, Math.floor(((top - cy) / ch) * rows + epsilon));
    const lastRow = Math.min(rows - 1, Math.ceil(((bottom - cy) / ch) * rows - epsilon) - 1);
    const hits = new Map<Event, number>();
    let selectedCells = 0;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        selectedCells++;
        for (const event of postings.get(row * cols + col) ?? []) {
          hits.set(event, (hits.get(event) ?? 0) + 1);
        }
      }
    }
    return [...hits].sort(([a, aCount], [b, bCount]) =>
      bCount / Math.min(selectedCells, b.cells.length) - aCount / Math.min(selectedCells, a.cells.length) ||
      a.startMs - b.startMs || a.id.localeCompare(b.id)
    ).map(([event]) => event);
  };
}
