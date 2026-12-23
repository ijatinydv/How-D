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
