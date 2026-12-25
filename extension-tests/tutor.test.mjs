import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {guideBody,noteAt,resolveSteps,sourceAt} from "../extension/tutor.mjs";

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
test("standard guide body omits teach and teaching body sends the flag once",()=>{
  assert.deepEqual(guideBody("Draw the mark","advanced",1,"rgb",false),
    {goal:"Draw the mark",level:"advanced",rows:1,rgb:"rgb"});
  assert.deepEqual(guideBody("Draw the mark","beginner",1,"rgb",true),
    {goal:"Draw the mark",level:"beginner",rows:1,rgb:"rgb",teach:true});
});
test("optional teaching controls sit in the existing form without a second send path",async()=>{
  const html=await readFile(new URL("../extension/studio.html",import.meta.url),"utf8");
  const practice=html.slice(html.indexOf('id="practice"'), html.indexOf('id="history"'));
  assert.match(practice,/id="watch"/);
  assert.match(practice,/Still unclear\? Teach me this step/);
  assert.ok(practice.indexOf('id="play"') < practice.indexOf("Teach me this step"));
  assert.match(html,/id="level"[\s\S]*id="teach"/);
  assert.match(html,/Explain while I watch/);
  assert.doesNotMatch(html,/id="teach"[^>]*checked/);
  const tutor=await readFile(new URL("../extension/tutor.mjs",import.meta.url),"utf8");
  assert.match(tutor,/textContent/);
  assert.doesNotMatch(tutor,/innerHTML/);
});
test("map source time onto start-inclusive end-exclusive teaching rows",()=>{
  const steps=resolveSteps({steps:[
    {row:2,change:"Later",why:"Second",practice:"Check"},
    {row:1,change:"First",why:"Start",practice:"Look"}
  ]},[{start:3,end:5},{start:8,end:10}]);
  assert.equal(noteAt(steps,3).step.change,"First");
  assert.equal(noteAt(steps,4.9).step.change,"First");
  assert.equal(noteAt(steps,5),null);
  assert.equal(noteAt(steps,8).step.change,"Later");
  assert.equal(noteAt(steps,10),null);
  assert.equal(noteAt(steps,6),null);
});
test("prefer the latest active start then the best rank on overlapping rows",()=>{
  const steps=[
    {step:{change:"Wide"},clip:{start:1,end:8},rank:1},
    {step:{change:"Late"},clip:{start:4,end:7},rank:2},
    {step:{change:"Same start weaker"},clip:{start:4,end:6},rank:3}
  ];
  assert.equal(noteAt(steps,4).step.change,"Late");
  assert.equal(noteAt(steps,3).step.change,"Wide");
});
test("paused scrubs recover source time from timeline offsets",()=>{
  const track={length:6,parts:[
    {start:10,end:12,offset:0},{start:10,end:12,offset:2},{start:20,end:22,offset:4}
  ]};
  assert.equal(sourceAt(track,0),10);
  assert.equal(sourceAt(track,1.5),11.5);
  assert.equal(sourceAt(track,2),10);
  assert.equal(sourceAt(track,4),20);
  assert.equal(sourceAt(track,6),22);
});
