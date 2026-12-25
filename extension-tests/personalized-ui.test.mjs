import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("personalized lesson action is opt-in markup beside the existing guide controls",async()=>{
  const html=await readFile(new URL("../extension/studio.html",import.meta.url),"utf8");
  assert.match(html,/id="watchPersonal"/);
  assert.match(html,/Watch my personalized lesson/);
  assert.match(html,/id="personalLesson"[^>]*hidden/);
  assert.match(html,/id="watchGuide"/);
  assert.match(html,/id="guided"/);
  assert.match(html,/id="watch"/);
  assert.match(html,/id="captions"> Show AI captions during matching moments/);
  assert.doesNotMatch(html,/id="captions"[^>]*checked/);
  assert.doesNotMatch(html,/id="teach"[^>]*checked/);
  assert.match(html,/id="personalCaption"/);
  assert.match(html,/id="personalCaptions"/);
});

test("teaching helper mentions the video lesson only as extra copy",async()=>{
  const tutor=await readFile(new URL("../extension/tutor.mjs",import.meta.url),"utf8");
  assert.match(tutor,/Includes a video lesson at your pace/);
  assert.match(tutor,/Uses one request/);
  assert.doesNotMatch(tutor,/innerHTML/);
});

test("studio and viewer keep a distinct personalized open path",async()=>{
  const studio=await readFile(new URL("../extension/studio.mjs",import.meta.url),"utf8");
  const viewer=await readFile(new URL("../extension/viewer.mjs",import.meta.url),"utf8");
  const html=await readFile(new URL("../extension/studio.html",import.meta.url),"utf8");
  assert.match(studio,/buildPersonalizedLesson/);
  assert.match(studio,/openPersonalized/);
  assert.match(viewer,/openPersonalized/);
  assert.match(viewer,/heldPart/);
  assert.match(viewer,/saveRecord/);
  assert.match(viewer,/playbackTime/);
  assert.match(viewer,/textContent/);
  assert.doesNotMatch(viewer,/innerHTML/);
  assert.match(html,/id="viewerTransport"/);
  assert.match(html,/id="practiceHold"/);
});

test("closed viewer dialog keeps native hidden display until opened",async()=>{
  const css=await readFile(new URL("../extension/studio.css",import.meta.url),"utf8");
  assert.match(css,/#viewer\[open\]\s*\{[^}]*display:\s*flex/);
  assert.doesNotMatch(css,/#viewer\s*\{[^}]*display:\s*flex/);
});

test("personalized chapter offsets use playback time and keep source timestamps",async()=>{
  const viewer=await readFile(new URL("../extension/viewer.mjs",import.meta.url),"utf8");
  assert.match(viewer,/clock\(displayTime\(clip\.offset\)\)/);
  assert.match(viewer,/clock\(clip\.start\).*clock\(clip\.end\)/);
  assert.doesNotMatch(viewer,/clock\(clip\.offset\)/);
});
