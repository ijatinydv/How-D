import { describe, expect, it } from "vitest";
import { adjustBox, containRect, pointToSource, selectionFromPoints, sourceBoxToPixels } from "../src/selection/coordinates";

describe("selection coordinates", () => {
  it("maps contain letterboxing without including bars", () => {
    const image = containRect(1000, 1000, 1920, 1080);
    expect(image).toEqual({ x: 0, y: 218.75, width: 1000, height: 562.5 });
    expect(pointToSource({ x: 500, y: 500 }, image)).toEqual({ x: 0.5, y: 0.5 });
    expect(pointToSource({ x: 500, y: 100 }, image)).toBeNull();
    expect(sourceBoxToPixels([0.25, 0.25, 0.5, 0.5], image)).toEqual({ x: 250, y: 359.375, width: 500, height: 281.25 });
  });

  it("clamps drag and keyboard adjustments to the lesson canvas", () => {
    const canvas: [number, number, number, number] = [0.1, 0.2, 0.6, 0.5];
    expect(selectionFromPoints({ x: 0.2, y: 0.3 }, { x: 0.9, y: 0.9 }, canvas)).toEqual([0.2, 0.3, expect.closeTo(0.5, 10), expect.closeTo(0.4, 10)]);
    expect(adjustBox([0.5, 0.5, 0.1, 0.1], canvas, 1, 1)).toEqual([0.6, 0.6, 0.1, 0.1]);
  });
});

it("maps the same source point across viewport sizes and high DPI", () => {
  for (const [w,h] of [[480,270],[900,900],[1920,1080],[500,180]]) {
    const rect = containRect(w,h,1280,720);
    const point = pointToSource({x:rect.x + rect.width / 4,y:rect.y + rect.height / 2},rect);
    expect(point).toEqual({x:0.25,y:0.5});
  }
});

it("keeps thin edge drags inside the canvas", () => {
  const [x,y,w,h] = selectionFromPoints({x:1,y:0.4},{x:1,y:0.6},[0,0,1,1]);
  expect(x+w).toBeLessThanOrEqual(1);
  expect(y+h).toBeLessThanOrEqual(1);
});
