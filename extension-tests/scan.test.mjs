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
      if(command==="restoreSpeed") return {rate:2};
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
  assert.match((await run([0,...Array(700).fill({ad:true})])).reason,/ad/);
  assert.match((await run([0,9])).reason,/playhead/);
  assert.match((await run([0,{paused:true,time:1}])).reason,/paused/);
  let retries=0;
  assert.match((await run([],{reopen:async()=>retries++})).reason,/stalled/);
  assert.equal(retries,1);
});
test("cancellation ignores pending samples",async()=>{
  await assert.rejects(run([0,"abort"]),{name:"AbortError"});
});

test("realign an autoplaying watch page after a stalled backward seek",async()=>{
  const result=await run([...Array(20).fill({wait:true}),2.8,{time:0,paused:true,rate:1},1,2,3],{rate:2,reopen:async()=>{}});
  assert.ok(result.calls.includes('restoreSpeed'));
  assert.equal(result.reason,"");
  assert.equal(result.calls.filter(c=>c==="inspect").length,2);
  assert.deepEqual(result.seen.slice(-3),[0,1,2]);
});

test("a mid-scan buffer stall resumes from the last section",async()=>{
  const retries=[];
  const result=await run([0,1,2,...Array(47).fill({wait:true}),{time:1.5,paused:true},2,3],
    {reopen:async t=>retries.push(t)});
  assert.deepEqual(retries,[1.5]);
  assert.equal(result.reason,"");
});

test("cancel does not wait for a blocked playback promise",async()=>{
  const controller=new AbortController();
  const pending=scanEarlier({cutoff:4,signal:controller.signal,
    source:()=>new Promise(()=>{})});
  controller.abort();
  await assert.rejects(pending,{name:"AbortError"});
});

test("a slow capture at double speed is not mistaken for a manual seek",async()=>{
  let ms=0;
  const result=await run([0,5,6],{rate:2,cutoff:6,now:()=>ms,delay:async()=>{ms+=2500;}});
  assert.equal(result.reason,"");
});

test("wait through ads without indexing ad frames or triggering stall recovery",async()=>{
  let notices=0;
  const result=await run([0,...Array(130).fill({ad:true}),1,2,3],{onAd:()=>notices++});
  assert.equal(result.reason,"");
  assert.equal(notices,1);
  assert.deepEqual(result.seen,[0,"gap",1,2]);
});

test("time spent processing the last frame counts toward playback progress",async()=>{
  let ms=0;
  const result=await run([0,5,6],{rate:2,cutoff:6,now:()=>ms,
    delay:async n=>{ms+=n;},pixels:()=>{ms+=2300;return true;}});
  assert.equal(result.reason,"");
  assert.deepEqual(result.seen,[0,5]);
});

test("a reloaded source may take over 20 seconds to become playable",async()=>{
  const checkpoints=[];
  const result=await run([0,1,2,...Array(138).fill({wait:true}),1.5,2,3],{
    reopen:async t=>checkpoints.push(t)
  });
  assert.equal(result.reason,"");
  assert.deepEqual(checkpoints,[1.5]);
  assert.deepEqual(result.seen.slice(-2),[1.5,2]);
});

test("four separate stalls after progress can recover on a long lesson",async()=>{
  const states=[0],points=[];
  for(let n=1;n<=240;n++){
    states.push(n);
    if(n%60===0) states.push(...Array(45).fill({wait:true}),n-.5);
  }
  states.push(241);
  const result=await run(states,{cutoff:241,reopen:async t=>points.push(t)});
  assert.equal(result.reason,"");
  assert.deepEqual(points,[59.5,119.5,179.5,239.5]);
});

test("a source that repeatedly sticks at one point has a finite retry limit",async()=>{
  const points=[],states=[0,1];
  for(let n=0;n<6;n++) states.push(...Array(45).fill({wait:true}),.5,1);
  const result=await run(states,{cutoff:500,reopen:async t=>points.push(t)});
  assert.match(result.reason,/stalled/);
  assert.equal(points.length,3);
});

test("quick scan preserves source timestamps and recovers at its own start",async()=>{
  const reopened=[];
  const result=await run([...Array(19).fill({wait:true}),375,375.5,376],{
    start:375,cutoff:376,reopen:t=>reopened.push(t)
  });
  assert.deepEqual(reopened,[375]);
  assert.deepEqual(result.seen.slice(-2),[375,375.5]);
  assert.equal(result.reason,"");
});
