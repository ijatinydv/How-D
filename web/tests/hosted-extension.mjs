// Isolated hosted-mode fixture. Intercepts the packaged Render origin. No paid calls.
import {chromium,expect} from "@playwright/test";
import {readFile,writeFile,cp,mkdtemp,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import preview from "./e2e/preview.mjs";

const GUIDE="https://howd.onrender.com";
const root=await mkdtemp(resolve("../.cache/hosted-ext-"));
const folder=join(root,"test-extension");
const stop=await preview();
const origin=process.env.HOWD_TEST_URL;
const launch=async extra=>chromium.launchPersistentContext("",{
  channel:"chromium",headless:true,
  args:["--disable-extensions-except="+folder,"--load-extension="+folder,...(extra||[])]
});

function json(status,body,headers={}){
  return {status,contentType:"application/json",headers:{"Cache-Control":"no-store",...headers},body:JSON.stringify(body)};
}

function steps(change){
  return {steps:[{row:1,change,why:"It defines the area.",practice:"Compare the edges."}]};
}
function pair(){
  return {steps:[
    {row:2,change:"Later mark settles.",why:"The second change holds.",practice:"Check the later edge."},
    {row:1,change:"First mark appears.",why:"The opening stroke lands.",practice:"Trace the first edge."}
  ]};
}

let context;
try{
  await cp(resolve("../extension"),folder,{recursive:true});
  const file=join(folder,"manifest.json");
  const manifest=JSON.parse(await readFile(file,"utf8"));
  expect(manifest.host_permissions).toBeUndefined();
  manifest.optional_host_permissions.push(GUIDE+"/*");
  // Test-only grants. The public ZIP keeps optional HTTPS access and no host_permissions.
  manifest.host_permissions=[GUIDE+"/*","http://127.0.0.1/*"];
  await writeFile(file,JSON.stringify(manifest));
  const catalog=await (await fetch(origin+"/lessons/catalog.json")).json();
  const lessonData=await (await fetch(origin+"/lessons/"+catalog.find(item=>item.id==="calibration").manifest)).json();
  await writeFile(join(folder,"catalog.json"),JSON.stringify({
    TestIndex01:{durationMs:lessonData.media.durationMs,canvas:lessonData.canvas,
      events:lessonData.events.map(e=>[e.startMs,e.endMs,e.cells])}
  }));

  context=await launch();
  const getWorker=()=>context.serviceWorkers()[0] || context.waitForEvent("serviceworker",{timeout:8000});
  const id=new URL((await getWorker()).url()).hostname;
  await context.close();
  context=await launch(["--allowlisted-extension-id="+id]);

  const source=await context.newPage();
  const src="/lessons/"+catalog.find(item=>item.id==="calibration").manifest.replace("lesson.json","source.mp4");
  await source.route("**/watch?*",route=>route.fulfill({contentType:"text/html",body:
    '<body style="margin:0;background:black"><video muted style="width:100vw;height:100vh" src="'+src+'"></video></body>'}));
  await source.goto(origin+"/watch?v=nOJwZflOkEI");
  await source.bringToFront();
  await source.locator("video").evaluate(v=>new Promise(resolve=>{
    v.onseeked=()=>resolve();
    v.currentTime=1.4;
  }));
  const worker=await getWorker();
  const tab=await worker.evaluate(async()=> (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
  const next=context.waitForEvent("page");
  await worker.evaluate(async ({tab})=>chrome.windows.create({type:"popup",width:560,height:780,
    url:chrome.runtime.getURL("studio.html?tab="+tab+"&v=nOJwZflOkEI")}),{tab});
  const page=await next;
  await page.waitForLoadState("load");
  await expect(page.locator("#hint")).toHaveText(/Skipped ahead/,{timeout:20000});
  page.on("pageerror",error=>console.log(error.message));
  const click=id=>page.locator("#"+id).click({timeout:5000});
  await expect(page.locator("#scan")).toBeVisible();
  const movie=source.locator("video");
  await movie.evaluate(v=>{v.currentTime=18;});
  await expect.poll(()=>movie.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
  await click("scan");
  await expect(page.locator("#status")).toContainText("Scan complete",{timeout:30000});
  const canvas=page.locator("#view"),rect=await canvas.boundingBox();
  await canvas.click({position:{x:rect.width*0.16,y:rect.height*0.33}});
  await expect(page.locator("#tutor")).toBeVisible();
  await expect(page.locator("#guideToken")).toHaveCount(0);
  await expect(page.locator("#hostedAccess")).toHaveCount(0);
  await expect(page.locator("details").filter({hasText:"Pair this extension"})).toBeHidden();
  await page.setViewportSize({width:390,height:780});
  await expect(page.locator("#sendGuide")).toBeVisible();
  await expect(page.getByText("Guide code")).toHaveCount(0);
  await page.setViewportSize({width:1280,height:800});
  await expect(page.locator("#sendGuide")).toBeVisible();
  await expect(page.getByText("Guide code")).toHaveCount(0);
  await page.locator("#goal").fill("Draw the mark");

  const calls=[];
  let mode="standard";
  let release;
  await context.route(GUIDE+"/**",async route=>{
    const request=route.request();
    const url=new URL(request.url());
    if(url.pathname==="/health"){
      return route.fulfill(json(200,{status:"ok",guideApi:3,provider:"openai",model:"gpt-6-luna",
        guidesEnabled:true,accessMode:"public"}));
    }
    expect(request.method()).toBe("POST");
    expect(url.pathname).toBe("/v2/tutor");
    expect(request.headers().authorization).toBeUndefined();
    const body=JSON.parse(request.postData()||"{}");
    expect(body.goal).toBeTruthy();
    expect(body.rgb).toBeTruthy();
    expect(body).not.toHaveProperty("token");
    calls.push({teach:!!body.teach,level:body.level,goal:body.goal,rows:body.rows,rgb:body.rgb});
    if(mode==="hang"){
      await new Promise(resolve=>{release=resolve;});
      return route.fulfill(json(200,steps("Stale pick")));
    }
    if(mode==="timeout"){
      await new Promise(()=>{});
      return;
    }
    if(mode==="busy") return route.fulfill(json(503,{error:"busy"},{"Retry-After":"5"}));
    if(mode==="disabled") return route.fulfill(json(503,{error:"disabled"}));
    if(mode==="ip") return route.fulfill(json(429,{error:"ip_limit"},{"Retry-After":"90"}));
    if(mode==="global") return route.fulfill(json(429,{error:"global_limit"},{"Retry-After":"120"}));
    if(mode==="invalid") return route.fulfill(json(502,{error:"invalid_guide"}));
    if(mode==="forbid") return route.fulfill(json(403,{error:"Invalid access code"}));
    if(mode==="pair" && body.teach) return route.fulfill(json(200,pair()));
    if(body.teach && body.level==="advanced") return route.fulfill(json(200,steps("The edge gains a closer dark mark.")));
    if(body.teach) return route.fulfill(json(200,steps("A dark mark appears beside the line.")));
    return route.fulfill(json(200,steps("A mark appears")));
  });

  let before=calls.length;
  await page.locator("#level").selectOption("advanced");
  await page.locator("#teach").check();
  await page.locator("#level").selectOption("beginner");
  expect(calls.length).toBe(before);

  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  expect(calls.length).toBe(before+1);
  expect(calls.at(-1)).toMatchObject({teach:true,level:"beginner",goal:"Draw the mark"});
  const evidence=calls.at(-1).rgb;
  await expect(page.locator("#lesson h3")).toBeHidden();
  await page.locator("#lesson article summary").click();
  await expect(page.locator("#lesson h3")).toContainText("A dark mark appears beside the line.");
  await page.locator("#lesson textarea").fill("Watch the mark appear.");
  await page.locator("#captions").check();
  await click("guided");
  await expect(source.locator("[data-howd-caption]")).toHaveText("AI · Watch the mark appear.");
  await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:9000});
  await click("watchGuide");
  await expect(page.locator("#teachChrome")).toBeVisible();
  await expect(page.locator("#teachLevel")).toHaveText("BEGINNER");
  await click("exitViewer");

  await expect(page.locator("#watchPersonal")).toBeVisible();
  await expect(page.locator("#personalLevel")).toHaveText("Beginner");
  const personalCalls=calls.length;
  await click("watchPersonal");
  await expect(page.locator("#personalChrome")).toBeVisible();
  await expect(page.locator("#personalPlayLevel")).toHaveText("BEGINNER");
  await expect(page.locator("#personalCaption")).toHaveText("Watch the mark appear.");
  await expect(page.locator("#watchStatus")).toContainText("Playing from",{timeout:9000});
  await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(0.5);
  expect(calls.length).toBe(personalCalls);
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:20000});
  await expect(page.locator("#toggle")).toHaveText("Play again");
  await expect(page.locator("#continueLesson")).toBeHidden();
  await expect(page.locator("#practiceHoldText")).not.toHaveText("");
  await click("exitViewer");
  await expect.poll(()=>movie.evaluate(v=>v.paused)).toBe(true);
  await expect(page.locator("#rate")).toHaveValue("0");
  await expect(page.locator("#captions")).toBeChecked();

  await page.locator("#level").selectOption("advanced");
  await expect(page.locator("#guideStatus")).toContainText("previous guide");
  await expect(page.locator("#personalLevel")).toHaveText("Beginner");
  expect(calls.length).toBe(before+1);
  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  expect(calls.length).toBe(before+2);
  expect(calls.at(-1).rgb).toBe(evidence);
  expect(calls.at(-1)).toMatchObject({teach:true,level:"advanced"});
  await page.locator("#lesson article summary").click();
  await expect(page.locator("#lesson h3")).toContainText("The edge gains a closer dark mark.");
  await click("watchGuide");
  await expect(page.locator("#teachLevel")).toHaveText("ADVANCED");
  await click("exitViewer");
  await expect(page.locator("#personalLevel")).toHaveText("Advanced");
  await click("watchPersonal");
  await expect(page.locator("#personalPlayLevel")).toHaveText("ADVANCED");
  await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(1);
  expect(calls.length).toBe(before+2);
  await click("exitViewer");

  await page.locator("#teach").uncheck();
  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  expect(calls.at(-1).teach).toBe(false);
  await expect(page.locator("#personalLesson")).toBeHidden();
  await page.locator("#lesson .primary").click();
  await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:8000});

  await page.locator("#teach").check();
  await page.locator("#level").selectOption("beginner");
  const box=await page.locator("#view").boundingBox();
  await page.locator("#view").hover({position:{x:box.width*0.04,y:box.height*0.04}});
  await page.mouse.down();
  await page.locator("#view").hover({position:{x:box.width*0.96,y:box.height*0.96}});
  await page.mouse.up();
  await expect(page.locator("#tutor")).toBeVisible();
  mode="pair";
  const pairCalls=calls.length;
  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  await expect(page.locator("#lesson article")).toHaveCount(2);
  await click("watchPersonal");
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:30000});
  await expect(page.locator("#continueLesson")).toBeVisible();
  await expect(page.locator("#toggle")).toBeHidden();
  await click("replayStep");
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:30000});
  await click("continueLesson");
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:30000});
  await expect(page.locator("#toggle")).toHaveText("Play again");
  await expect(page.locator("#continueLesson")).toBeHidden();
  expect(calls.length).toBe(pairCalls+1);
  await click("exitViewer");
  mode="standard";

  for(const [nextMode,text] of [
    ["ip","hourly guide limit"],
    ["global","demo guide limit"],
    ["busy","busy"],
    ["disabled","paused"],
    ["invalid","failed validation"],
    ["forbid","needs an update"]
  ]){
    mode=nextMode;
    await click("sendGuide");
    await expect(page.locator("#guideStatus")).toContainText(text,{timeout:8000});
    await expect(page.locator("#play")).toBeEnabled();
    await click("play");
    await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:8000});
  }

  mode="hang";
  const pending=click("sendGuide");
  await expect(page.locator("#cancelGuide")).toBeVisible();
  await expect.poll(()=>calls.length).toBeGreaterThan(before+4);
  await click("cancelGuide");
  release?.();
  await pending;
  await expect(page.locator("#guideStatus")).toContainText("Stopped waiting");
  await expect(page.locator("#lesson article")).toHaveCount(0);
  await expect(page.locator("#play")).toBeEnabled();

  mode="standard";
  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  mode="hang";
  const stale=click("sendGuide");
  await expect.poll(()=>typeof release).toBe("function");
  await page.locator("#goal").fill("Different goal");
  release();
  await stale;
  await expect(page.locator("#lesson article")).toHaveCount(0);
  await expect(page.locator("#guideStatus")).not.toContainText("Stale pick");

  mode="timeout";
  await page.locator("#goal").fill("Draw the mark");
  await expect(page.locator("#sendGuide")).toBeEnabled();
  await click("sendGuide");
  await expect(page.locator("#guideStatus")).toContainText("timed out",{timeout:125000});
  await expect(page.locator("#play")).toBeEnabled();

  console.log("Hosted mock guide, teaching, limits, cancel, timeout and stale response checks passed");
  await page.close();
  await source.close();

  await context.close();
  const deniedManifest=JSON.parse(await readFile(file,"utf8"));
  deniedManifest.host_permissions=["http://127.0.0.1/*"];
  await writeFile(file,JSON.stringify(deniedManifest));
  context=await launch(["--allowlisted-extension-id="+id]);
  const deniedWorker=await getWorker();
  const deniedSource=await context.newPage();
  await deniedSource.route("**/watch?*",route=>route.fulfill({contentType:"text/html",body:
    '<body style="margin:0;background:black"><video muted style="width:100vw;height:100vh" src="'+src+'"></video></body>'}));
  await deniedSource.goto(origin+"/watch?v=nOJwZflOkEI");
  await deniedSource.bringToFront();
  await deniedSource.locator("video").evaluate(v=>new Promise(resolve=>{
    v.onseeked=()=>resolve();
    v.currentTime=1.4;
  }));
  const deniedTab=await deniedWorker.evaluate(async()=> (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
  const deniedNext=context.waitForEvent("page");
  await deniedWorker.evaluate(async ({tab})=>chrome.windows.create({type:"popup",width:560,height:780,
    url:chrome.runtime.getURL("studio.html?tab="+tab+"&v=nOJwZflOkEI")}),{tab:deniedTab});
  const denied=await deniedNext;
  await denied.waitForLoadState("load");
  await expect(denied.locator("#hint")).toHaveText(/Skipped ahead/,{timeout:20000});
  await deniedSource.locator("video").evaluate(v=>{v.currentTime=7;});
  await denied.locator("#scan").click();
  await expect(denied.locator("#status")).toContainText("Scan complete",{timeout:18000});
  const deniedBox=await denied.locator("#view").boundingBox();
  await denied.locator("#view").click({position:{x:deniedBox.width*0.16,y:deniedBox.height*0.33}});
  await denied.locator("#goal").fill("Draw the mark");
  let deniedCalls=0;
  await context.route(GUIDE+"/**",route=>{deniedCalls++; return route.fulfill(json(200,steps("A mark appears")));});
  // Headless Chromium does not complete the optional-host prompt, so deny in the page.
  await denied.evaluate(()=>{chrome.permissions.request=async()=>false;});
  await denied.locator("#sendGuide").click();
  await expect(denied.locator("#guideStatus")).toContainText("Service access declined",{timeout:8000});
  expect(deniedCalls).toBe(0);
  await expect(denied.locator("#play")).toBeEnabled();
  console.log("Hosted permission denial kept replay available and sent no guide request");
} finally {
  await context?.close();
  await stop();
  await rm(root,{recursive:true,force:true});
}
