import test from "node:test";
import assert from "node:assert/strict";
import {Samples,comparisons} from "../extension/evidence.mjs";

const frames=Array.from({length:201},(_,i)=>({time:i/2}));
const box=[0,0,.05,.05];
const events=Array.from({length:90},(_,i)=>({time:i+1,cells:[0,1]}));
test("exclude disabled matches and unrelated cells, bound long windows",()=>{
  const rows=comparisons(frames,events,[{enabled:false,start:0,end:10},{enabled:true,start:12,end:80}],box);
  assert.equal(rows.length,6);
  assert.ok(rows.at(-1).time>65);
  assert.ok(rows.every(r=>r.start>=12 && r.end<=80 && r.end-r.start<=6.51));
  assert.deepEqual(comparisons(frames,events,[{enabled:true,start:0,end:80}],[.6,.6,.1,.1]),[]);
});
test("skip evidence gaps and retain strongest localized change",()=>{
  const clips=[{enabled:true,start:0,end:10}];
  assert.deepEqual(comparisons([frames[0],frames[20]],events,clips,box),[]);
  const rows=comparisons(frames,[{time:2,cells:[0,1000,2000]},{time:3,cells:[0,1]}],clips,box);
  assert.equal(rows[0].time,3);
});
test("long sessions retain bounded samples from both ends, then clear",()=>{
  const samples=new Samples();
  for(let t=0;t<1800;t++) samples.add(t,()=>"a".repeat(30000));
  assert.ok(samples.bytes<=16*1024*1024);
  assert.equal(samples.frames[0].time,0);
  assert.ok(samples.frames.at(-1).time>1780);
  samples.clear();
  assert.equal(samples.frames.length,0);
});

test("show the settled result and include it in replay without crossing a gap",()=>{
  const clip=[{enabled:true,start:1,end:10}];
  const edit=[{time:3,cells:[0]}];
  const [row]=comparisons(frames,edit,clip,box);
  assert.equal(row.after.time,7.5);
  assert.equal(row.end,row.after.time);
  const gap=frames.filter(f=>f.time<=5 || f.time>=7);
  assert.equal(comparisons(gap,edit,clip,box)[0].after.time,5);
});
