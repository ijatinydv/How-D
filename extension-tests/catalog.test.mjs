import {test} from "node:test";
import assert from "node:assert/strict";
import {readyIndex} from "../extension/catalog.mjs";
import {Index} from "../extension/index.mjs";

test("an indexed late arrival can query earlier edits in a cropped canvas",()=>{
  const catalog={example:{durationMs:60000,canvas:[.25,0,.5,1],events:[[2000,5000,[0]]]}};
  assert.equal(readyIndex(catalog,"other",60),undefined);
  assert.equal(readyIndex(catalog,"example",65),undefined);
  const index=new Index();
  index.events=readyIndex(catalog,"example",60);
  assert.deepEqual(index.find([0,0,.1,.1]),[]);
  assert.deepEqual(index.find([.25,0,.1,.1]),[{time:2,start:1,end:5.85}]);
});
