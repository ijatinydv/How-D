import { afterEach, expect, it, vi } from "vitest";
import minimal from "../../contracts/examples/minimal.json";
import { getCatalog, loadLesson } from "../src/lesson/load";

function respond(body: unknown) {
  vi.stubGlobal("window", { location: { origin: "http://localhost" } });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)));
}
afterEach(() => vi.unstubAllGlobals());

it("resolves the poster and video within a versioned package", async () => {
  respond(minimal);
  const lesson = await loadLesson("portrait/abc/lesson.json");
  expect(lesson.media.poster).toBe("/lessons/portrait/abc/poster.webp");
  expect(lesson.media.src).toBe("/lessons/portrait/abc/source.mp4");
});

it("rejects malformed lessons and ambiguous catalog entries", async () => {
  respond({ ...minimal, version: 3 });
  await expect(loadLesson("test/lesson.json")).rejects.toThrow();
  const entry = {id: "one", title: "Example", manifest: "one/lesson.json"};
  respond([entry,entry]);
  await expect(getCatalog()).rejects.toThrow();
});

it("accepts legacy catalogs and validates unique video mappings",async ()=>{
  const old = {id:"a",title:"One",manifest:"a.json"};
  const mapped = {...old,id:"b",youtubeId:"A_1234-5678"};
  respond([old,mapped]);
  expect(await getCatalog()).toEqual([old,mapped]);
  for(const youtubeId of [null, "bad", mapped.youtubeId]){
    respond([{...old,youtubeId},mapped]);
    await expect(getCatalog()).rejects.toThrow();
  }
});
