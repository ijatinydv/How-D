import {test} from "node:test";
import assert from "node:assert/strict";
import {lookup,validateRemote} from "../extension/service.mjs";

const data={durationMs:6000,canvas:[0,0,1,1],events:[[100,500,[10]]]};
test("rejects invalid service geometry and out-of-bounds timestamps",()=>{
  for(const patch of [{canvas:[0,0,1,9]},{durationMs:400},{events:[[0,1,[3600]]]},
    {events:[[0,1,[-1]]]},{events:[[0,1,[.25]]]},{durationMs:Infinity}])
    assert.throws(()=>validateRemote({...data,...patch}));
});
test("unknown ID returns a fallback and cancelled polling stops",async t=>{
  const abort=new AbortController();
  const mock=t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:404}));
  assert.equal(await lookup("TestIndex01",abort.signal),null);
  mock.mock.mockImplementation(async()=>new Response(null,{status:202}));
  await assert.rejects(lookup("TestIndex01",abort.signal,()=>abort.abort()),{name:"AbortError"});
  assert.equal(mock.mock.callCount(),2);
});
