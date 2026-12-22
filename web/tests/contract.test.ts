import { describe, expect, it } from "vitest";
import minimal from "../../contracts/examples/minimal.json";
import { validateLesson } from "../src/lesson/validate";

const sample = () => structuredClone(minimal);

describe("lesson contract", () => {
  it("accepts minimal and unchanged lessons", () => {
    expect(validateLesson(sample()).id).toBe("portrait");
    const empty = sample();
    empty.events = [];
    expect(validateLesson(empty).events).toEqual([]);
  });

  it("rejects out-of-range cells, duplicate IDs, and dangling links", () => {
    const badCell = sample();
    badCell.events[0].cells = [3600];
    expect(() => validateLesson(badCell)).toThrow();

    const duplicate = sample();
    duplicate.events.push(structuredClone(duplicate.events[0]));
    expect(() => validateLesson(duplicate)).toThrow();

    const dangling = sample() as unknown as { events: Array<{ links: unknown[] }> };
    dangling.events[0].links = [{ targetId: "missing", relation: "possible_context", evidenceMs: 1, origin: "rule" }];
    expect(() => validateLesson(dangling)).toThrow();
  });

  it("accepts panel controls without changed canvas cells", () => {
    const control = sample();
    control.events[0].kind = "control";
    control.events[0].cells = [];
    expect(validateLesson(control).events[0].cells).toEqual([]);
  });
});
