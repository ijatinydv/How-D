// Isolated localhost fixture. No network requests to YouTube or production permission changes.
import {chromium,expect} from "@playwright/test";
import {readFile,writeFile,cp,mkdtemp,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import preview from "./e2e/preview.mjs";

const root=await mkdtemp(resolve("../.cache/ext-"));
const folder=join(root,"test-extension");
const stop=await preview();
const origin=process.env.HOWD_TEST_URL;
const launch=async (extra=[])=>chromium.launchPersistentContext("",{
  channel:"chromium",headless:true,
  args:["--disable-extensions-except="+folder,"--load-extension="+folder,...extra]
});
let context;
try {
  await cp(resolve("../extension"),folder,{recursive:true});
  const file=join(folder,"manifest.json");
  const manifest=JSON.parse(await readFile(file,"utf8"));
  expect(manifest.host_permissions).toBeUndefined();
  manifest.host_permissions=["http://127.0.0.1/*"];
  await writeFile(file,JSON.stringify(manifest));
  context=await launch();
  const getWorker=()=>context.serviceWorkers()[0] || context.waitForEvent("serviceworker",{timeout:8000});
  const id=new URL((await getWorker()).url()).hostname;
  await context.close();
  context=await launch(["--allowlisted-extension-id="+id]);
  const worker=await getWorker();
  for(const [lesson,edit,x,y] of [
    ["calibration",3,.16,.33],["portrait",22,.43,.47],
    ["button",30,.37,.72],["equation",51,.125,.81]
  ]){
    const source=await context.newPage();
    const catalog=await (await fetch(origin+"/lessons/catalog.json")).json();
    const src="/lessons/"+catalog.find(item=>item.id===lesson).manifest.replace("lesson.json","source.mp4");
    await source.route("**/watch?*",route=>route.fulfill({contentType:"text/html",body:
      '<body style="margin:0;background:black"><video muted style="width:100vw;height:100vh" src="'+src+'"></video></body>'}));
    await source.goto(origin+"/watch?v=nOJwZflOkEI");
    await source.locator("video").evaluate((v,t)=>new Promise(resolve=>{
      v.onseeked=()=>resolve();
      v.currentTime=t-1.6;
    }),edit);
    const tab=await worker.evaluate(async()=> (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
    const next=context.waitForEvent("page");
    await worker.evaluate(async tab=>chrome.windows.create({type:"popup",width:560,height:780,
      url:chrome.runtime.getURL("studio.html?tab="+tab+"&v=nOJwZflOkEI")}),tab);
    const page=await next;
    page.on("pageerror",error=>console.log(error.message));
    const click=id=>page.locator("#"+id).click({timeout:5000});
    await click("start");
    try {
      await expect(page.locator("#work")).toBeVisible({timeout:8000});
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
  await context?.close();
  await stop();
  await rm(root,{recursive:true,force:true});
}
