import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Canvas, Lesson } from "../lesson/types";
import { adjustBox, containRect, pointToSource, selectionFromPoints, sourceBoxToPixels, type Point } from "./coordinates";

export interface CanvasOverlayProps { lesson: Lesson; box: Canvas | null; onSelect: (box: Canvas) => void }

export function CanvasOverlay({ lesson, box, onSelect }: CanvasOverlayProps) {
  const element = useRef<HTMLDivElement>(null);
  const start = useRef<Point | null>(null);
  const [draft, setDraft] = useState<Canvas | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const node = element.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const image = containRect(size.width, size.height, lesson.media.width, lesson.media.height);
  const selected = draft ?? box;
  const pixels = selected ? sourceBoxToPixels(selected, image) : null;

  function point(event: PointerEvent<HTMLDivElement>, clamp = true): Point | null {
    const bounds = event.currentTarget.getBoundingClientRect();
    const imageNow = containRect(bounds.width, bounds.height, lesson.media.width, lesson.media.height);
    const source = pointToSource({ x: event.clientX - bounds.left, y: event.clientY - bounds.top }, imageNow);
    if (!source) return null;
    const [x, y, width, height] = lesson.canvas;
    if (!clamp && (source.x < x || source.y < y || source.x > x + width || source.y > y + height)) return null;
    return { x: Math.max(x, Math.min(source.x, x + width)), y: Math.max(y, Math.min(source.y, y + height)) };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const at = point(event, false);
    if (!at) return;
    start.current = at;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft(selectionFromPoints(at, at, lesson.canvas));
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || !start.current) return;
    const at = point(event);
    if (at) setDraft(selectionFromPoints(start.current, at, lesson.canvas));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || !start.current) return;
    const at = point(event);
    if (at) onSelect(selectionFromPoints(start.current, at, lesson.canvas));
    else if (draft) onSelect(draft);
    start.current = null;
    setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return <div
    ref={element}
    role="button"
    tabIndex={0}
    aria-label="Select an area of the video. Drag to select; arrow keys move; Shift and arrow keys resize."
    style={{ position: "absolute", inset: 0, overflow: "hidden", cursor: "crosshair", touchAction: "none", outlineColor: "var(--color-accent)" }}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={() => { start.current = null; setDraft(null); }}
    onKeyDown={event => {
      const delta = event.altKey ? 0.001 : 0.01;
      const dx = event.key === "ArrowLeft" ? -delta : event.key === "ArrowRight" ? delta : 0;
      const dy = event.key === "ArrowUp" ? -delta : event.key === "ArrowDown" ? delta : 0;
      if (!dx && !dy && event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      const [x, y, w, h] = lesson.canvas;
      const center = { x: x + w / 2, y: y + h / 2 };
      const current = box ?? selectionFromPoints(center, center, lesson.canvas);
      onSelect(adjustBox(current, lesson.canvas, dx, dy, event.shiftKey));
    }}
  >
    {pixels && <div aria-hidden="true" style={{ position: "absolute", left: pixels.x, top: pixels.y, width: pixels.width, height: pixels.height, boxSizing: "border-box", border: "2px solid var(--color-accent)", boxShadow: "0 0 0 9999px rgba(16, 18, 22, 0.46)", pointerEvents: "none" }} />}
  </div>;
}
