import type { Canvas } from "../lesson/types";

export interface Rect { x: number; y: number; width: number; height: number }
export interface Point { x: number; y: number }

export function containRect(viewWidth: number, viewHeight: number, sourceWidth: number, sourceHeight: number): Rect {
  if (viewWidth <= 0 || viewHeight <= 0 || sourceWidth <= 0 || sourceHeight <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const scale = Math.min(viewWidth / sourceWidth, viewHeight / sourceHeight);
  const width = Math.min(viewWidth, sourceWidth * scale);
  const height = Math.min(viewHeight, sourceHeight * scale);
  return { x: (viewWidth - width) / 2, y: (viewHeight - height) / 2, width, height };
}

export function pointToSource(point: Point, image: Rect): Point | null {
  if (image.width <= 0 || image.height <= 0 || point.x < image.x || point.y < image.y || point.x > image.x + image.width || point.y > image.y + image.height) return null;
  return { x: (point.x - image.x) / image.width, y: (point.y - image.y) / image.height };
}

export function sourceBoxToPixels(box: Canvas, image: Rect): Rect {
  return { x: image.x + box[0] * image.width, y: image.y + box[1] * image.height, width: box[2] * image.width, height: box[3] * image.height };
}

export function selectionFromPoints(start: Point, end: Point, canvas: Canvas, clickSize = 0.06): Canvas {
  const left = Math.max(canvas[0], Math.min(start.x, end.x));
  const top = Math.max(canvas[1], Math.min(start.y, end.y));
  const right = Math.min(canvas[0] + canvas[2], Math.max(start.x, end.x));
  const bottom = Math.min(canvas[1] + canvas[3], Math.max(start.y, end.y));
  if (right - left < 0.001 && bottom - top < 0.001) {
    const width = Math.min(canvas[2], canvas[2] * clickSize);
    const height = Math.min(canvas[3], width);
    return [Math.max(canvas[0], Math.min(start.x - width / 2, canvas[0] + canvas[2] - width)), Math.max(canvas[1], Math.min(start.y - height / 2, canvas[1] + canvas[3] - height)), width, height];
  }
  const width = Math.min(canvas[2], Math.max(0.001, right - left));
  const height = Math.min(canvas[3], Math.max(0.001, bottom - top));
  return [Math.min(left, canvas[0] + canvas[2] - width),
    Math.min(top, canvas[1] + canvas[3] - height), width, height];
}

export function adjustBox(box: Canvas, canvas: Canvas, dx: number, dy: number, resize = false): Canvas {
  const [x, y, width, height] = box;
  if (resize) return [x, y, Math.max(0.001, Math.min(width + dx, canvas[0] + canvas[2] - x)), Math.max(0.001, Math.min(height + dy, canvas[1] + canvas[3] - y))];
  return [Math.max(canvas[0], Math.min(x + dx, canvas[0] + canvas[2] - width)), Math.max(canvas[1], Math.min(y + dy, canvas[1] + canvas[3] - height)), width, height];
}
