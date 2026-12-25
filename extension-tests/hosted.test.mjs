import test from "node:test";
import assert from "node:assert/strict";
import {requestGuide} from "../extension/tutor.mjs";

test("send the guide code only to the packaged Render host",async t=>{
  const fetch=t.mock.method(globalThis,"fetch",async()=>({ok:true}));
  const body={goal:"shading",rows:1,level:"beginner",rgb:"test"};
  assert.deepEqual(Object.keys(body).sort(),["goal","level","rgb","rows"]);
  assert.equal("teach" in body,false);
  const {signal}=new AbortController();
  await requestGuide("https://demo.onrender.com/*","private-code",signal,body);
  await requestGuide(undefined,"private-code",signal,body);
  const [[url,cloud],[localUrl,local]]=fetch.mock.calls.map(c=>c.arguments);
  assert.equal(String(url),"https://demo.onrender.com/v2/tutor");
  assert.equal(cloud.headers.Authorization,"Bearer private-code");
  assert.equal(cloud.redirect,"error");
  assert.equal(cloud.credentials,"omit");
  assert.deepEqual(JSON.parse(cloud.body),body);
  assert.equal(localUrl,"http://127.0.0.1:4175/v2/tutor");
  assert.equal(local.headers.Authorization,undefined);
});
