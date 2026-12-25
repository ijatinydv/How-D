// Isolated localhost fixture. No network requests to YouTube or production permission changes.
import {chromium,expect} from "@playwright/test";
import {readFile,writeFile,cp,mkdtemp,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import preview from "./e2e/preview.mjs";

const scanPainting=process.env.HOWD_TEST_COMMONS==="scan";
const root=await mkdtemp(resolve("../.cache/ext-"));
const folder=join(root,"test-extension");
const stop=await preview();
const origin=process.env.HOWD_TEST_URL;
const launch=async (extra=[])=>chromium.launchPersistentContext("",{
  channel:"chromium",headless:true,
  args:["--disable-extensions-except="+folder,"--load-extension="+folder,...extra]
});
let context,tutor;
const verifyTutor=process.env.HOWD_VERIFY_TUTOR==="1" && scanPainting;
try {
  await cp(resolve("../extension"),folder,{recursive:true});
  const file=join(folder,"manifest.json");
  const manifest=JSON.parse(await readFile(file,"utf8"));
  expect(manifest.host_permissions).toBeUndefined();
  manifest.host_permissions=["http://127.0.0.1/*"];
  delete manifest.optional_host_permissions;
  if(process.env.HOWD_TEST_PORT){
    const modulePath=join(folder,"service.mjs");
    await writeFile(modulePath,(await readFile(modulePath,"utf8")).replace(":4175/",":"+Number(process.env.HOWD_TEST_PORT)+"/"));
  }
  await writeFile(file,JSON.stringify(manifest));
  const catalog=await (await fetch(origin+"/lessons/catalog.json")).json();
  const lessonData=await (await fetch(origin+"/lessons/"+catalog.find(item=>item.id==="portrait").manifest)).json();
  if(!process.env.HOWD_TEST_COMMONS) await writeFile(join(folder,"catalog.json"),JSON.stringify({
    TestIndex01:{durationMs:lessonData.media.durationMs,canvas:lessonData.canvas,
      events:lessonData.events.map(e=>[e.startMs,e.endMs,e.cells])}
  }));
  if(scanPainting) await writeFile(join(folder,"catalog.json"),"{}");
  context=await launch();
  const getWorker=()=>context.serviceWorkers()[0] || context.waitForEvent("serviceworker",{timeout:8000});
  const id=new URL((await getWorker()).url()).hostname;
  await context.close();
  const compare=process.env.HOWD_COMPARE_LEVELS==="mock";
  if(compare) expect(process.env.HOWD_ALLOW_INFERENCE).not.toBe("1");
  if(verifyTutor || process.env.HOWD_MOCK_TUTOR==="1" || compare){
    const {spawn}=await import("node:child_process");
    const {createInterface}=await import("node:readline");
    tutor=spawn(process.env.HOWD_PYTHON || "python",["../scripts/tutor_fixture.py",id,...(compare?["compare"]:[])],
      {stdio:["pipe","pipe","inherit"],windowsHide:true});
    const lines=createInterface({input:tutor.stdout});
    const {value}=await lines[Symbol.asyncIterator]().next();
    expect(Number(value)).toBeGreaterThan(0);
    const path=join(folder,"tutor.mjs");
    await writeFile(path,(await readFile(path,"utf8")).replace(":4175/",":"+Number(value)+"/"));
  }
  context=await launch(["--allowlisted-extension-id="+id]);
  const welcome=await context.newPage();
  await welcome.goto("chrome-extension://"+id+"/studio.html");
  await expect(welcome.locator("#welcome a")).toHaveAttribute("href",/93lMLEuxSLk&t=145s/);
  await expect(welcome.locator("#welcome")).toBeVisible();
  await expect(welcome.locator("#intro")).toBeHidden();
  await welcome.close();
  const worker=await getWorker();
  for(const [lesson,edit,x,y,mode] of process.env.HOWD_TEST_COMMONS ? [["portrait",99,.39,.33,"commons"]] : process.env.HOWD_TEST_PORT ? [["portrait",22,.43,.47,"service"]] : [
    ["calibration",3,.16,.33],["calibration",3,.16,.33,"manual"],["portrait",22,.43,.47],
    ["button",30,.37,.72],["equation",51,.125,.81],["portrait",22,.43,.47,true]
  ]){
    if(process.env.HOWD_TEST_LIBRARY && mode!==true) continue;
    const indexed=mode==="manual"?false:mode;
    const source=await context.newPage();
    const videoId=indexed==="commons" ? "93lMLEuxSLk" : indexed==="service" ? "ServiceId01" : indexed ? "TestIndex01" : "nOJwZflOkEI";
    if(indexed==="commons"){
      const data=await readFile("../.cache/Speedpainting_timelapse_Krita_2.8.webm");
      await source.route("**/sample.webm",route=>{
        const from=Number(route.request().headers().range?.match(/bytes=(\d+)/)?.[1]||0);
        return route.fulfill({status:206,contentType:"video/webm",body:data.subarray(from),
          headers:{"Content-Range":"bytes "+from+"-"+(data.length-1)+"/"+data.length,"Accept-Ranges":"bytes"}});
      });
    }
    const src=indexed==="commons" ? "/sample.webm" : "/lessons/"+catalog.find(item=>item.id===lesson).manifest.replace("lesson.json","source.mp4");
    await source.route("**/watch?*",route=>route.fulfill({contentType:"text/html",body:
      '<body style="margin:0;background:black"><video muted style="width:100vw;height:100vh" src="'+src+'"></video></body>'}));
    await source.goto(origin+"/watch?v="+videoId);
    await source.locator("video").evaluate((v,t)=>new Promise(resolve=>{
      v.onseeked=()=>resolve();
      v.currentTime=t-1.6;
    }),indexed==="commons" ? 146.6 : indexed ? 60 : edit);
    const tab=await worker.evaluate(async()=> (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
    const next=context.waitForEvent("page");
    await worker.evaluate(async ({tab,videoId})=>chrome.windows.create({type:"popup",width:560,height:780,
      url:chrome.runtime.getURL("studio.html?tab="+tab+"&v="+videoId)}),{tab,videoId});
    const page=await next;
    // The popup can be visible before its module has installed click handlers.
    await page.waitForLoadState("load");
    await expect(page.locator("#hint")).toHaveText(/Skipped ahead|This video has a full index/,{timeout:20000});
    page.on("pageerror",error=>console.log(error.message));
    const click=id=>page.locator("#"+id).click({timeout:5000});
    if(lesson==="calibration" && mode!=="manual"){
      await page.route("http://127.0.0.1:4175/v1/index/*",route=>route.abort(),{times:1});
      await expect(page.locator("#scan")).toBeVisible();
      await expect(page.locator("#lookup")).toBeHidden();
      await page.locator("#traceOptions summary").click();
      await click("lookup");
      await expect(page.locator("#lookupStatus")).toContainText("No connection");
      await page.route("http://127.0.0.1:4175/v1/index/*",route=>route.fulfill({status:404,body:"{}"}),{times:1});
      await click("lookup");
      await expect(page.locator("#lookupStatus")).toContainText("isn’t registered");
      await page.route("http://127.0.0.1:4175/v1/index/*",route=>route.fulfill({status:202,body:"{}"}));
      await click("lookup");
      await expect(page.locator("#lookupStatus")).toContainText("Analyzing");
      await click("lookup");
      await expect(page.locator("#lookupStatus")).toContainText("cancelled");
    }
    if(indexed==="service"){
      if(!await page.locator("#lookup").isVisible()) await page.locator("#traceOptions summary").click();
      await click("lookup");
      await expect(page.locator("#start")).toHaveText("Use current frame",{timeout:45000});
    }
    if(compare && lesson==="calibration" && mode!=="manual"){
      const movie=source.locator("video");
      await movie.evaluate(v=>{v.currentTime=7;});
      await expect.poll(()=>movie.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
      await click("scan");
      await expect(page.locator("#status")).toContainText("Scan complete",{timeout:18000});
      const canvas=page.locator("#view"),rect=await canvas.boundingBox();
      await canvas.click({position:{x:rect.width*x,y:rect.height*y}});
      await expect(page.locator("#teachMe")).toBeVisible();
      await page.locator("#goal").fill("Draw the mark");
      let tutorCalls=0;
      page.on("request",req=>{if(req.url().includes("/v2/tutor")) tutorCalls++;});
      await page.locator("#teach").check();
      await page.locator("#level").selectOption("beginner");
      expect(tutorCalls).toBe(0);
      await page.route("**/v2/tutor",route=>route.fulfill({status:400,json:{error:"Invalid comparison"}}),{times:1});
      await click("sendGuide");
      await expect(page.locator("#guideStatus")).toContainText("does not support teaching");
      await expect(page.locator("#play")).toBeEnabled();
      await click("sendGuide");
      await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
      await expect(page.locator("#teachChrome")).toBeHidden();
      await click("watchGuide");
      await expect(page.locator("#teachChrome")).toBeVisible();
      await expect(page.locator("#teachLevel")).toHaveText("BEGINNER");
      await expect(page.locator("#teachNotice")).toContainText("A dark mark appears beside the line.");
      await expect(page.locator("#watchStatus")).toContainText("Playing from",{timeout:9000});
      await click("toggle");
      await expect(page.locator("#watchStatus")).toHaveText("Paused");
      await expect(page.locator("#teachNotice")).toContainText("A dark mark appears beside the line.");
      await page.locator("#scrub").evaluate(el=>{
        el.value="0";
        el.dispatchEvent(new Event("change"));
      });
      await expect(page.locator("#teachLevel")).toHaveText("BEGINNER");
      await page.screenshot({path:"../.cache/teach-beginner-desktop.png"});
      await page.setViewportSize({width:360,height:800});
      await page.screenshot({path:"../.cache/teach-beginner-narrow.png"});
      await page.setViewportSize({width:800,height:800});
      await page.screenshot({path:"../.cache/teach-beginner-800.png"});
      await click("exitViewer");
      await page.locator("#level").selectOption("advanced");
      await expect(page.locator("#guideStatus")).toContainText("previous guide");
      expect(tutorCalls).toBe(2);
      await click("sendGuide");
      await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
      await click("watchGuide");
      await expect(page.locator("#teachLevel")).toHaveText("ADVANCED");
      await expect(page.locator("#teachNotice")).toContainText("The edge gains a closer dark mark.");
      await expect(page.locator("#watchStatus")).toContainText("Playing from",{timeout:9000});
      await page.screenshot({path:"../.cache/teach-advanced-desktop.png"});
      await click("store");
      await expect(page.locator("#store")).toHaveText("Saved ✓");
      await click("exitViewer");
      await page.locator("#library").click();
      await page.locator("#saved .primary").click();
      await expect(page.locator("#watchStatus")).toContainText("Playing from",{timeout:12000});
      await expect(page.locator("#teachChrome")).toBeHidden();
      await click("exitViewer");
      await page.locator("#list input").uncheck();
      await expect(page.locator("#teachMe")).toBeHidden();
      console.log("MOCK comparison only · beginner and advanced teaching panels checked");
      await page.close();
      await source.close();
      break;
    }
    if(lesson==="calibration" && mode!=="manual"){
      const movie=source.locator("video");
      await movie.evaluate(v=>{v.currentTime=7;});
      await expect.poll(()=>movie.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
      await click("scan");
      await expect(page.locator("#scanning")).toBeVisible();
      await click("cancelScan");
      await expect(page.locator("#status")).toContainText("Cancelled.");
      await expect.poll(()=>movie.evaluate(v=>v.currentTime)).toBeCloseTo(7,1);
      await click("scan");
      await expect(page.locator("#status")).toContainText("Scan complete",{timeout:18000});
      expect(await movie.evaluate(v=>v.paused)).toBe(true);
      await expect.poll(()=>movie.evaluate(v=>v.currentTime)).toBeCloseTo(7,1);
      const canvas=page.locator("#view"),rect=await canvas.boundingBox();
      await canvas.click({position:{x:rect.width*x,y:rect.height*y}});
      await expect(page.locator("#list input")).toHaveCount(1);
      if(tutor){
        await page.locator("#goal").fill("Draw the mark");
        await page.locator("#level").selectOption("advanced");
        await expect(page.locator("#teach")).not.toBeChecked();
        await expect(page.locator("#teachMe")).toBeVisible();
        await expect(page.locator("#teachHint")).toBeHidden();
        await page.locator("#teachMe").click();
        await expect(page.locator("#teach")).toBeFocused();
        await expect(page.locator("#teach")).not.toBeChecked();
        let tutorCalls=0;
        const countTutor=route=>{tutorCalls++; return route.continue();};
        await page.route("**/v2/tutor",countTutor);
        await page.locator("#teach").check();
        await expect(page.locator("#teachHint")).toContainText("Compare details and check your technique");
        await page.locator("#level").selectOption("beginner");
        await expect(page.locator("#teachHint")).toContainText("One visible change and one thing to try");
        await page.locator("#level").selectOption("advanced");
        await page.locator("#teach").uncheck();
        await expect(page.locator("#teachHint")).toBeHidden();
        expect(tutorCalls).toBe(0);
        await page.unroute("**/v2/tutor",countTutor);
        await page.route("**/v2/tutor",route=>route.fulfill({
          status:502,json:{error:"invalid_guide"}
        }),{times:1});
        await click("sendGuide");
        await expect(page.locator("#guideStatus")).toContainText("failed validation");
        await expect(page.locator("#play")).toBeEnabled();
        await click("sendGuide");
        await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
        await expect(page.locator("#teachMe")).toBeHidden();
        await expect(page.locator("#lesson article")).toHaveCount(1);
        await expect(page.locator("#lesson h3")).toBeHidden();
        await expect(page.locator("#lesson .primary")).toContainText("Replay original");
        await page.locator("#lesson article summary").click();
        await expect(page.locator("#lesson h3")).toContainText("A mark appears");
        await page.locator("#lesson .primary").click();
        await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:8000});
        await expect(page.locator("#captions")).not.toBeChecked();
        await page.locator("#lesson textarea").fill("Watch the mark appear.");
        await page.locator("#captions").check();
        await page.selectOption("#zoom","2");
        await page.selectOption("#rate",".5");
        await page.selectOption("#repeat","2");
        await movie.evaluate(v=>{v.playbackRate=1.25;});
        const caption=source.locator("[data-howd-caption]");
        await click("guided");
        for(const pass of [1,2]){
          await expect(page.locator("#position")).toContainText("Pass "+pass+" of 2",{timeout:9000});
          await expect(caption).toHaveText("AI · Watch the mark appear.");
          await expect(movie).toHaveCSS("scale","2");
          await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(.5);
        }
        await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:9000});
        await expect(caption).toHaveCount(0);
        await expect(movie).toHaveCSS("scale","none");
        expect(await movie.evaluate(v=>v.playbackRate)).toBe(1.25);
        await click("guided");
        await expect(caption).toBeVisible();
        await click("play");
        await expect(caption).toHaveCount(0);
        await expect(movie).toHaveCSS("clip-path","none");
        await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(1.25);
        await movie.evaluate(v=>{v.playbackRate=1;});
        await page.selectOption("#rate","0");
        await page.selectOption("#zoom","1");
        await page.selectOption("#repeat","1");
        await click("watchGuide");
        await expect(page.locator("#watchStatus")).toContainText("Playing from",{timeout:9000});
        await expect(page.locator("#teachChrome")).toBeHidden();
        await expect(caption).toBeVisible();
        await click("exitViewer");
        await expect(caption).toHaveCount(0);
        console.log("Guided repeat, edited captions, speed, zoom, stop and restoration passed");
        await page.locator("#goal").fill("Different goal");
        await expect(page.locator("#guided")).toBeHidden();
        await expect(page.locator("#captions")).not.toBeChecked();
        await expect(page.locator("#lesson article")).toHaveCount(0);
        await click("sendGuide");
        await expect(page.locator("#guideStatus")).toContainText("budget");
      }
      await click("play");
      await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:8000});
      const end=await movie.evaluate(v=>v.currentTime);
      expect(end).toBeGreaterThan(3);
      expect(end).toBeLessThan(5);
      console.log("Unindexed cancellation, restore, scan from 7s, replay",end);
      await page.close();
      await source.close();
      continue;
    }
    if(scanPainting){
      await click("scan");
      await expect(page.locator("#status")).toContainText("Scan complete",{timeout:240000});
      const view=page.locator("#view"),box=await view.boundingBox();
      await view.click({position:{x:box.width*x,y:box.height*y}});
      if(verifyTutor){
        await page.locator("#goal").fill("How did the painter build the window bars?");
        await page.locator("#tutor summary").filter({hasText:"Preview"}).click();
        await page.locator("#comparison canvas").screenshot({path:"../.cache/tutor-pairs.png"});
        await click("sendGuide");
        await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:50000});
        console.log("Hosted guide",await page.locator("#lesson").innerText());
        await page.locator("#lesson .primary").click();
        await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:12000});
        const stopped=await source.locator("video").evaluate(v=>v.currentTime);
        console.log("Guide replay stopped",stopped);
        expect(stopped).toBeGreaterThan(99);
        expect(stopped).toBeLessThan(104);
      }
      const rows=page.locator("#list .row");
      const ranges=await rows.locator("button:first-of-type").allTextContents();
      console.log("Unindexed painting",await page.locator("#stats").innerText(),ranges);
      const hit=ranges.findIndex(text=>{
        const [a,b]=Array.from(text.matchAll(/(\d+):(\d+)/g),m=>Number(m[1])*60+Number(m[2]));
        return a<=100 && b>=99;
      });
      expect(hit).toBeGreaterThanOrEqual(0);
      await rows.nth(hit).locator(".solo").click();
      await click("play");
      await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:60000});
      console.log("Unindexed painting replay stopped",await source.locator("video").evaluate(v=>v.currentTime));
      await page.close();
      await source.close();
      continue;
    }
    if(indexed) await click("start");
    else {
      await page.locator("#traceOptions summary").click();
      await click("watchEdits");
    }
    try {
      await expect(page.locator("#work")).toBeVisible({timeout:8000});
      if(indexed){
        await expect(page.locator("#stats")).toContainText("Full lesson");
        const view=page.locator("#view");
        const rect=await view.boundingBox();
        await view.click({position:{x:rect.width*x,y:rect.height*y}});
        if(indexed==="commons"){
          const row=page.locator("#list .row").filter({hasText:"1:38"});
          await row.locator(".solo").click();
          await expect(page.locator("#list input:checked")).toHaveCount(1);
          await click("play");
          await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:9000});
          const time=await source.locator("video").evaluate(v=>v.currentTime);
          expect(time).toBeGreaterThan(100);
          expect(time).toBeLessThan(103);
          console.log("Licensed painting: arrived at 145s, replay ended",time);
          await page.close();
          await source.close();
          continue;
        }
        await expect(page.locator("#list input")).toHaveCount(6);
        await page.locator("#list button:not(.solo)").nth(2).click();
        await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:7000});
        const time=await source.locator("video").evaluate(v=>v.currentTime);
        expect(time).toBeGreaterThan(22);
        expect(time).toBeLessThan(24);
        if(indexed===true){
          const checks=page.locator("#list input");
          for(const i of [0,1,3,4]) await checks.nth(i).uncheck();
          await click("play");
          await expect(page.locator("#position")).toContainText("Clip 1 of 2");
          await expect(page.locator("#position")).toContainText("Clip 2 of 2",{timeout:8000});
          await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:8000});
          expect(await source.locator("video").evaluate(v=>v.currentTime)).toBeGreaterThan(54);
          console.log("Two selected portrait clips completed in order");
          await page.selectOption("#rate",".5");
          await click("watch");
          const state=page.locator("#watchStatus");
          await expect(state).toContainText("Playing from",{timeout:12000});
          await expect(page.locator("#chapters button")).toHaveCount(2);
          await expect.poll(()=>page.locator("#picture").evaluate(c=>
            c.getContext("2d").getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3 && v>50)
          )).toBe(true);
          await click("toggle");
          await expect(state).toHaveText("Paused");
          await page.locator("#viewerTitle").fill("Eye practice");
          await click("store");
          await expect(page.locator("#store")).toHaveText("Saved ✓");
          await page.locator("#scrub").evaluate(el=>{
            el.value=String(Number(el.max)*.6);
            el.dispatchEvent(new Event("change"));
          });
          await expect(state).toContainText("Playing from");
          await expect(page.locator("#chapters button").last()).toHaveAttribute("aria-current","true");
          await expect(state).toHaveText("Replay complete.",{timeout:8000});
          const url=page.url();
          await page.close();
          const reopened=await context.newPage();
          await reopened.goto(url);
          await reopened.locator("#library").click();
          await expect(reopened.locator("#saved h3")).toHaveText("Eye practice");
          await reopened.locator("#saved .primary").click();
          await expect(reopened.locator("#watchStatus")).toContainText("Playing from",{timeout:12000});
          await expect.poll(()=>source.locator("video").evaluate(v=>v.playbackRate)).toBe(.5);
          await expect(reopened.locator("#work")).toBeHidden();
          await reopened.locator("#exitViewer").click();
          await reopened.locator("#library").click();
          await reopened.getByRole("button",{name:"Delete",exact:true}).click();
          await reopened.getByRole("button",{name:"Confirm delete"}).click();
          await expect(reopened.locator("#saved article")).toHaveCount(0);
          console.log("Watch, pause, save, seek, reopen without scan and deletion passed");
          await reopened.close();
          await source.close();
          continue;
        }
        console.log("Indexed portrait: arrived at 58.4s, replayed eye edit at 22s, ended",time);
        await page.close();
        await source.close();
        continue;
      }
      await source.locator("video").evaluate(v=>v.play());
      await expect.poll(()=>source.locator("video").evaluate(v=>v.currentTime),{timeout:13000}).toBeGreaterThan(edit+1.6);
      await click("finish");
      await expect(page.locator("#stats")).toContainText("change samples");
      const box=await page.locator("#view").boundingBox();
      await page.locator("#view").click({position:{x:box.width*x,y:box.height*y}});
      await expect(page.locator("#list input")).toHaveCount(1);
      await page.locator("#list input").uncheck();
      await expect(page.locator("#play")).toBeDisabled();
      await page.locator("#list input").check();
      await click("add");
      await page.locator("#view").click({position:{x:box.width*.01,y:box.height*.01}});
      await expect(page.locator("#summary")).toContainText("2 regions");
      await page.locator("#step").press("End");
      await expect(page.locator("#status")).toContainText("paused frame");
      await expect.poll(()=>source.locator("video").evaluate(v=>v.currentTime)).toBeGreaterThan(edit);
      await click("play");
      await expect(page.locator("#status")).toHaveText("Replay complete.",{timeout:7000});
      const end=await source.locator("video").evaluate(v=>v.currentTime);
      expect(end).toBeGreaterThan(edit);
      expect(end).toBeLessThan(edit+2);
      console.log(lesson,"Real tab capture and replay passed",await page.locator("#stats").innerText(),end);
      await click("play");
      await expect(page.locator("#status")).toContainText("Playing from");
      await click("clear");
      await expect(page.locator("#results")).toBeHidden();
      await expect.poll(()=>source.locator("video").evaluate(v=>v.paused)).toBe(true);
      await source.close();
      await expect(page.locator("#work")).toBeHidden();
      await page.close();
    } catch(error) {
      console.log(await page.locator("body").innerText());
      throw error;
    }
  }
} finally {
  tutor?.stdin.end();
  await context?.close();
  await stop();
  await rm(root,{recursive:true,force:true});
}
