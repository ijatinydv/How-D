import type {CatalogEntry} from "./load";

export function validId(value:unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{11}$/.test(value);
}

export function youtubeId(input:string) {
  const raw = input.trim();
  if (!/^https:\/\/(?:youtu\.be\/[\w-]{11}|(?:(?:www|m)\.)?youtube\.com\/watch)(?:[?#]|$)/i.test(raw)) return;
  const url = new URL(raw);
  const ids = url.searchParams.getAll("v");
  const short = url.hostname === "youtu.be";
  if (ids.length !== (short ? 0 : 1)) return;
  const id = short ? url.pathname.slice(1) : ids[0];
  if (validId(id)) return id;
}

export function resolveYoutube(input:string, catalog:CatalogEntry[]) {
  const id = youtubeId(input);
  if(id) return catalog.find(item=>item.youtubeId===id);
}
