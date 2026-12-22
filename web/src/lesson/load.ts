import { validId } from "./youtube";
import type { Lesson } from "./types";
import { validateLesson } from "./validate";

export interface CatalogEntry { id: string; title: string; manifest: string; youtubeId?: string }

function lessonPath(path: string): string {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes(":") || path.includes("?") || path.includes("#") || path.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid lesson path");
  }
  return path;
}

function lessonsUrl(path: string): URL {
  return new URL(`/lessons/${lessonPath(path)}`, window.location.origin);
}

async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url.pathname}: ${response.status}`);
  return response.json() as Promise<unknown>;
}

export async function getCatalog(): Promise<CatalogEntry[]> {
  const input = await fetchJson(new URL("/lessons/catalog.json", window.location.origin));
  if (!Array.isArray(input) || !input.every(entry => entry !== null && typeof entry === "object" && typeof entry.id === "string" && typeof entry.title === "string" && typeof entry.manifest === "string")) {
    throw new Error("Invalid lesson catalog");
  }
  if (new Set(input.map(entry => entry.id)).size !== input.length ||
      input.some(entry => !entry.id.trim() || !entry.title.trim())) throw new Error("Invalid catalog entries");
  const mapped = input.filter(entry => entry.youtubeId !== undefined);
  if (mapped.some(entry => !validId(entry.youtubeId)) ||
      new Set(mapped.map(entry => entry.youtubeId)).size !== mapped.length) {
    throw new Error("Invalid YouTube mapping");
  }
  return input.map(entry => ({ id: entry.id, title: entry.title, manifest: lessonPath(entry.manifest),
    ...(entry.youtubeId ? {youtubeId:entry.youtubeId} : {}) }));
}

export async function loadLesson(manifest: string): Promise<Lesson> {
  const url = lessonsUrl(manifest);
  const lesson = validateLesson(await fetchJson(url));
  const asset = (path: string) => new URL(path, url).pathname;
  return {
    ...lesson,
    events: lesson.events.map(event => event.thumbnail
      ? { ...event, thumbnail: asset(event.thumbnail) } : event),
    media: { ...lesson.media, src: asset(lesson.media.src), poster: asset(lesson.media.poster) },
  };
}
