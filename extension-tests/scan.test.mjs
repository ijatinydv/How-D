import test from "node:test";
import assert from "node:assert/strict";
import {scanEarlier} from "../extension/scan.mjs";

async function run(states,opts={}){
  const seen=[],calls=[];
  let time=0;
  const controller=new AbortController();
  const reason=await scanEarlier({cutoff:3,signal:controller.signal,
    source:async command=>{
      calls.push(command);
      if(command==="inspect") return {paused:true};
      if(command==="resume") return {started:true};
      const state=states.shift();
      if(state==="abort") controller.abort();
      return typeof state==="number"?{time:state}:state||{wait:true};
    },index:{add:t=>seen.push(t),gap:()=>seen.push("gap")},progress:()=>{},pixels:()=>true,
    delay:async ms=>{time+=ms;},now:()=>time,...opts});
  return {reason,seen,calls};
}
test("seek, play, gap and stop before the saved frame",async()=>{
  const result=await run([{time:0,paused:true},.5,{wait:true},1,2,3,4]);
  assert.equal(result.reason,"");
  assert.deepEqual(result.seen,[0,.5,"gap",1,2]);
  assert.deepEqual(result.calls.slice(0,3),["inspect","frame","resume"]);
});
test("ads, user seeks, pauses and stalls interrupt scanning",async()=>{
  assert.match((await run([0,{ad:true}])).reason,/ad/);
  assert.match((await run([0,9])).reason,/playhead/);
  assert.match((await run([0,{paused:true,time:1}])).reason,/paused/);
  let retries=0;
  assert.match((await run([],{reopen:async()=>retries++})).reason,/stalled/);
  assert.equal(retries,1);
});
test("cancellation ignores pending samples",async()=>{
  await assert.rejects(run([0,"abort"]),{name:"AbortError"});
});
