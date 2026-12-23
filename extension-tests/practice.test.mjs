import test from "node:test";
import assert from "node:assert/strict";
import {planLesson} from "../extension/practice.mjs";

test("practice keeps source order, merges overlap and repeats each clip",()=>{
  const source=[{start:8,end:10},{start:1,end:4},{start:2,end:6},{start:6,end:8,enabled:false}];
  const playlist=planLesson(source,2);
  assert.deepEqual(playlist.map(s=>[s.start,s.end,s.pass]),[[1,6,1],[1,6,2],[8,10,1],[8,10,2]]);
  assert.equal(source[0].start,8);
  assert.equal(source[1].end,4);
});
test("captions are clipped to selected intervals and blank corrections are omitted",()=>{
  const cues=[{start:1,end:4,text:" First "},{start:4,end:5,text:" "},{start:6,end:10,text:"Outside"}];
  const [clip]=planLesson([{start:2,end:6}],1,cues);
  assert.deepEqual(clip.cues,[{start:2,end:4,text:"First"}]);
  assert.deepEqual(planLesson([clip])[0].cues,[]);
});
test("reject invalid timing and uncontrolled loops",()=>{
  assert.deepEqual(planLesson([{start:4,end:4},{start:0,end:Infinity},{start:-1,end:1}]),[]);
  assert.throws(()=>planLesson([],Infinity),RangeError);
});
