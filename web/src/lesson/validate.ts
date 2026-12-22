import Ajv2020 from "ajv/dist/2020";
import schema from "../../../contracts/lesson.v1.schema.json";
import type { Lesson } from "./types";

const ajv = new Ajv2020({ allErrors: true });
const validateSchema = ajv.compile<Lesson>(schema);

function rectValid(rect: readonly number[]): boolean {
  const [x, y, width, height] = rect;
  return x >= 0 && y >= 0 && x < 1 && y < 1 && width > 0 && height > 0 && x + width <= 1 && y + height <= 1;
}

function localPath(path: string): boolean {
  return path.length > 0 && !path.startsWith("/") && !path.includes("\\") && !path.includes(":") && !path.includes("?") && !path.includes("#") &&
    path.split("/").every(part => part !== "" && part !== "." && part !== "..");
}

function sortedUnique(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || value > values[index - 1]);
}

export function validateLesson(input: unknown): Lesson {
  if (!validateSchema(input)) {
    throw new Error(ajv.errorsText(validateSchema.errors));
  }
  const lesson = input;
  if (!rectValid(lesson.canvas) || !localPath(lesson.media.src) || !localPath(lesson.media.poster)) {
    throw new Error("Invalid canvas or media path");
  }
  const events = new Map(lesson.events.map(event => [event.id, event]));
  if (events.size !== lesson.events.length) throw new Error("Duplicate event IDs");
  for (const event of lesson.events) {
    if (event.endMs <= event.startMs || event.endMs > lesson.media.durationMs) throw new Error("Invalid event time");
    if (!sortedUnique(event.cells) || event.cells.some(cell => cell < 0 || cell >= lesson.grid.cols * lesson.grid.rows)) throw new Error("Invalid cells");
    if (event.cells.length === 0 && event.kind !== "control") throw new Error("Empty non-control event");
    if (!sortedUnique(event.evidenceMs) || event.evidenceMs.some(time => time < 0 || time > lesson.media.durationMs)) throw new Error("Invalid evidence time");
    if (event.crop && !rectValid(event.crop)) throw new Error("Invalid crop");
    if (event.thumbnail && !localPath(event.thumbnail)) throw new Error("Invalid thumbnail path");
    for (const link of event.links) {
      const target = events.get(link.targetId);
      if (!target || target.startMs >= event.startMs || link.evidenceMs > lesson.media.durationMs) throw new Error("Invalid context link");
    }
  }
  return lesson;
}
