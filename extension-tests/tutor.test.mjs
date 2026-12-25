import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolveSteps} from "../extension/tutor.mjs";

const rows=[{start:3,end:5},{start:8,end:10}];
const step=row=>({row,change:"New stroke",why:"Outline",practice:"Repeat"});
test("keep relevance while teaching in chronological order and using local times",()=>{
  const steps=resolveSteps({steps:[{...step(2),start:0},step(1)]},rows);
  assert.deepEqual(steps.map(s=>[s.rank,s.clip.start]),[[2,3],[1,8]]);
  assert.deepEqual(resolveSteps({steps:[]},rows),[]);
});
test("reject fabricated or repeated evidence and missing explanations",()=>{
  for(const steps of [[step(0)],[step(3)],[step(1),step(1)],[{row:1}],[step("1")]])
    assert.throws(()=>resolveSteps({steps},rows));
});
test("caption opt-in stays off and the default guide wording is unchanged",async()=>{
  const html=await readFile(new URL("../extension/studio.html",import.meta.url),"utf8");
  assert.match(html,/id="captions"> Show AI captions during matching moments/);
  assert.doesNotMatch(html,/id="captions"[^>]*checked/);
  assert.match(html,/Send to OpenAI · Build my guide/);
  assert.match(html,/Optional AI guide · Send up to six cropped pairs, your goal and level/);
  const studio=await readFile(new URL("../extension/studio.mjs",import.meta.url),"utf8");
  assert.match(studio,/\$\("captions"\)\.checked=false/);
  assert.match(studio,/step\.caption\?\?step\.change/);
});
