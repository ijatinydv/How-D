import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {requestGuide,retryWait} from "../extension/tutor.mjs";

test("hosted and local guide requests send no credential",async t=>{
  const fetch=t.mock.method(globalThis,"fetch",async()=>({ok:true}));
  const body={goal:"shading",rows:1,level:"beginner",rgb:"test"};
  assert.deepEqual(Object.keys(body).sort(),["goal","level","rgb","rows"]);
  assert.equal("teach" in body,false);
  const {signal}=new AbortController();
  await requestGuide("https://demo.onrender.com/*",signal,body);
  await requestGuide(undefined,signal,body);
  const [[url,cloud],[localUrl,local]]=fetch.mock.calls.map(c=>c.arguments);
  assert.equal(String(url),"https://demo.onrender.com/v2/tutor");
  assert.equal(cloud.headers.Authorization,undefined);
  assert.equal(cloud.redirect,"error");
  assert.equal(cloud.credentials,"omit");
  assert.deepEqual(JSON.parse(cloud.body),body);
  assert.equal(localUrl,"http://127.0.0.1:4175/v2/tutor");
  assert.equal(local.headers.Authorization,undefined);
  assert.equal("token" in JSON.parse(cloud.body),false);
});

test("hosted studio markup has no guide code field",async()=>{
  const html=await readFile(new URL("../extension/studio.html",import.meta.url),"utf8");
  const css=await readFile(new URL("../extension/studio.css",import.meta.url),"utf8");
  const tutor=await readFile(new URL("../extension/tutor.mjs",import.meta.url),"utf8");
  const manifest=JSON.parse(await readFile(new URL("../extension/manifest.json",import.meta.url),"utf8"));
  assert.doesNotMatch(html,/guideToken|hostedAccess|Guide code|access code/i);
  assert.doesNotMatch(css,/guideToken|hostedAccess/);
  assert.doesNotMatch(tutor,/guideToken|Authorization|Bearer /);
  assert.equal(manifest.version,"0.8.2");
  assert.deepEqual(manifest.optional_host_permissions,["http://127.0.0.1/*"]);
  assert.equal(manifest.host_permissions,undefined);
});

test("retry wait uses Retry-After seconds and a safe fallback",()=>{
  assert.equal(retryWait({headers:{get:()=>"90"}}),"2 minutes");
  assert.equal(retryWait({headers:{get:()=>"1"}}),"1 second");
  assert.equal(retryWait({headers:{get:()=>null}}),"a little while");
  assert.equal(retryWait({headers:{get:()=>"nope"}}),"a little while");
});

test("limit and pause messages stay distinct from local pairing and budget text",async()=>{
  const tutor=await readFile(new URL("../extension/tutor.mjs",import.meta.url),"utf8");
  assert.match(tutor,/This network has reached its hourly guide limit\. Try again in /);
  assert.match(tutor,/People on the same Wi-Fi share this limit/);
  assert.match(tutor,/Today.s demo guide limit has been reached\. Try again in /);
  assert.match(tutor,/The guide service is busy\. Try again in a few seconds/);
  assert.match(tutor,/AI guides are paused/);
  assert.match(tutor,/This guide service needs an update/);
  assert.match(tutor,/Pair this extension ID with the tutor service/);
  assert.match(tutor,/The tutor call budget is used up/);
  assert.doesNotMatch(tutor,/Enter the guide access code/);
  assert.doesNotMatch(tutor,/Check the guide access code/);
});
