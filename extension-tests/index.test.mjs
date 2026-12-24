import test from "node:test";
import assert from "node:assert/strict";
import {Index,selection} from "../extension/index.mjs";

const box=[.10,.15,.12,.1];
function pixels(value=0){
  const p=new Uint8ClampedArray(320*180*4);
  for(let y=30;y<38;y++) p.fill(value,(320*y+35)*4,(320*y+43)*4);
  return p;
}
function feed(values){
  const index=new Index();
  values.forEach((n,i)=>index.add(i*.25,pixels(n)));
  return index;
}

test("a moving obstruction lasting two samples is ignored",()=>{
  assert.deepEqual(feed([0,0,230,230,0,0,0]).find(box),[]);
});
test("persistent edits merge, sort and keep source times",()=>{
  const index=feed([0,0,90,90,90,90,90,90,90,90,90,90,90,180,180,180]);
  assert.deepEqual(index.find(box).map(hit=>hit.time),[.5,3.25]);
  assert.deepEqual(index.find([.5,.5,.2,.2]),[]);
});
test("a seek and scene cut do not become edits",()=>{
  const index=feed([0,0,0]);
  for(const t of [10,10.25,10.5]) index.add(t,pixels(255));
  for(const t of [11,11.25,11.5]) index.add(t,pixels().fill(255));
  assert.deepEqual(index.find(box),[]);
});
test("reverse drag and edge click are bounded",()=>{
  assert.deepEqual(selection([.5,.5],[.25,.25]),[.25,.25,.25,.25]);
  const [x,y,w,h]=selection([1,1],[1,1]);
  assert.ok(x+w<=1 && y+h<=1 && w>0 && h>0);
});

const detail=[35/320,30/180,8/320,8/180];
function scan(values,target){
  const index=new Index();
  index.track(pixels(target),100);
  values.forEach((n,i)=>index.add(100+i*.5,pixels(n)));
  return index;
}

test("a subtle fill reaches the final color without a raw stable event",()=>{
  const index=scan([0,0,0,10,22,22,22],22);
  assert.deepEqual(index.find(detail),[]);
  const [change]=index.picks(detail);
  assert.equal(change.start,100);
  assert.ok(change.end>=102);
  assert.deepEqual(index.picks([.5,.5,.05,.05]),[]);
});
test("short pointer passes do not outweigh an earlier permanent edit",()=>{
  const index=scan([0,0,0,200,200,200,200,200,200,200,200,200,0,200,200,200,200],200);
  const hits=index.picks(detail);
  assert.equal(hits.length,1);
  assert.ok(hits[0].end<106);
});
test("target comparisons cannot bridge a sampling interruption",()=>{
  const index=scan([0,0,0],20);
  index.gap();
  for(const t of [102,102.5,103]) index.add(t,pixels(20));
  assert.deepEqual(index.picks(detail),[]);
});

test("a fill in the final sample is corroborated only by a nearby saved frame",()=>{
  const index=scan([0,0,0,0,200],200);
  assert.deepEqual(index.picks(detail,110),[]);
  assert.equal(index.picks(detail,102.4)[0].end,102.4);
});

test("a finishing highlight keeps the nearby handwriting in the replay",()=>{
  const index=scan([0,0,0,50,50,50,50,50,50,50,50,50,50,50,220],220);
  const [clip]=index.picks(detail,107.3);
  assert.ok(clip.start<=101.5 && clip.end>=107);
});
