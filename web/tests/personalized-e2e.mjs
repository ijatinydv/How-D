// Free packaged-ZIP check for personalized lessons. Mock provider only. No paid calls.
import {chromium,expect} from "@playwright/test";
import {readFile,writeFile,mkdir,mkdtemp,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import preview from "./e2e/preview.mjs";

const GUIDE="https://howd.onrender.com";
const shots=resolve("../.cache/phase-725");
await mkdir(shots,{recursive:true});
const root=await mkdtemp(resolve("../.cache/personal-zip-"));
const folder=join(root,"ext");
const packed=spawnSync(process.env.HOWD_PYTHON || "python",["../scripts/package_extension.py","--guide-url",GUIDE],{stdio:"inherit"});
if(packed.status) throw Error("Package failed");
const unzip=spawnSync(process.env.HOWD_PYTHON || "python",["-c",
  "from zipfile import ZipFile; ZipFile(r'"+resolve("../dist/howd-chrome.zip").replaceAll("\\","/")+"').extractall(r'"+folder.replaceAll("\\","/")+"')"
],{stdio:"inherit"});
if(unzip.status) throw Error("Could not extract candidate ZIP");
const stop=await preview();
const origin=process.env.HOWD_TEST_URL;
const launch=async extra=>chromium.launchPersistentContext("",{
  channel:"chromium",headless:true,
  args:["--disable-extensions-except="+folder,"--load-extension="+folder,...(extra||[])]
});
function json(status,body){
  return {status,contentType:"application/json",body:JSON.stringify(body)};
}
const pair={steps:[
  {row:2,change:"Later overlap settles.",why:"The second stroke crosses the first.",practice:"Keep the lines separate."},
  {row:1,change:"First overlap appears.",why:"The opening mark lands.",practice:"Trace the first edge slowly."}
]};

let context;
try{
  const manifest=JSON.parse(await readFile(join(folder,"manifest.json"),"utf8"));
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.version).toBe("0.8.2");
  expect(await readFile(join(folder,"personalized.mjs"),"utf8")).toContain("buildPersonalizedLesson");
  expect(await readFile(join(folder,"checkpoint.mjs"),"utf8")).toContain("holdAfter");
  manifest.optional_host_permissions=[...new Set([...(manifest.optional_host_permissions||[]),GUIDE+"/*"])];
  manifest.host_permissions=[GUIDE+"/*","http://127.0.0.1/*"];
  await writeFile(join(folder,"manifest.json"),JSON.stringify(manifest));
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
  const movie=source.locator("video");
  await movie.evaluate(v=>new Promise(resolve=>{v.onseeked=()=>resolve(); v.currentTime=18;}));
  const originalRate=await movie.evaluate(v=>v.playbackRate);
  const worker=await getWorker();
  const tab=await worker.evaluate(async()=>(await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
  const next=context.waitForEvent("page");
  await worker.evaluate(async ({tab})=>chrome.windows.create({type:"popup",width:560,height:780,
    url:chrome.runtime.getURL("studio.html?tab="+tab+"&v=nOJwZflOkEI")}),{tab});
  const page=await next;
  await page.waitForLoadState("load");
  page.on("pageerror",error=>console.log(error.message));
  await expect(page.locator("#scan")).toBeVisible({timeout:20000});
  await page.locator("#scan").click();
  await expect(page.locator("#status")).toContainText("Scan complete",{timeout:30000});
  const canvas=page.locator("#view"),rect=await canvas.boundingBox();
  await canvas.hover({position:{x:rect.width*0.04,y:rect.height*0.04}});
  await page.mouse.down();
  await canvas.hover({position:{x:rect.width*0.96,y:rect.height*0.96}});
  await page.mouse.up();
  await expect(page.locator("#tutor")).toBeVisible();
  await expect(page.locator("#watchPersonal")).toHaveCount(1);
  await expect(page.locator("#personalLesson")).toBeHidden();

  const calls=[];
  await context.route(GUIDE+"/**",async route=>{
    const request=route.request();
    if(new URL(request.url()).pathname==="/health")
      return route.fulfill(json(200,{status:"ok",guideApi:3,provider:"openai",model:"mock",guidesEnabled:true,accessMode:"public"}));
    const body=JSON.parse(request.postData()||"{}");
    calls.push({teach:!!body.teach,level:body.level,goal:body.goal,rows:body.rows,rgb:body.rgb});
    if(!body.teach) return route.fulfill(json(200,{steps:[{row:1,change:"A mark appears",why:"Area",practice:"Look"}]}));
    return route.fulfill(json(200,pair));
  });

  await page.locator("#goal").fill("Draw the mark");
  await page.locator("#teach").check();
  await page.locator("#level").selectOption("beginner");
  await page.locator("#sendGuide").click();
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  expect(calls).toHaveLength(1);
  const evidence=calls[0];
  expect(evidence.rows).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#watchPersonal")).toBeVisible();
  await expect(page.locator("#personalPlan")).toContainText("0.5×");
  await page.setViewportSize({width:360,height:740});
  await page.locator("#personalLesson").screenshot({path:join(shots,"action-narrow.png")});
  await page.setViewportSize({width:1080,height:800});
  await page.locator("#personalLesson").screenshot({path:join(shots,"action-wide.png")});
  await expect(page.locator("#viewer")).toBeHidden();

  await page.locator("#watchPersonal").click();
  await expect(page.locator("#personalPlayLevel")).toHaveText("BEGINNER");
  await expect(page.locator("#personalCaption")).toHaveText("First overlap appears.");
  await expect(page.locator("#elapsed")).toContainText("/");
  const beginnerMax=Number(await page.locator("#scrub").getAttribute("max"));
  expect(beginnerMax).toBeGreaterThan(0);
  await expect(page.locator("#elapsed")).toContainText("/ "+Math.floor(beginnerMax/60)+":"+String(Math.floor(beginnerMax%60)).padStart(2,"0"));
  const chapterLabels=await page.locator("#chapters button").allTextContents();
  expect(chapterLabels.length).toBeGreaterThan(0);
  for(const label of chapterLabels) expect(label).toMatch(/\d+:\d+ – \d+:\d+/);
  expect(chapterLabels[0].startsWith("0:00")).toBe(true);
  await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(0.5);
  await expect.poll(()=>movie.evaluate(v=>v.currentTime)).toBeGreaterThan(1);
  const pixels=await page.locator("#picture").evaluate(c=>{
    const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    return d.some((v,i)=>i%4===0 && v>8);
  });
  expect(pixels).toBe(true);
  await page.locator("#viewer").screenshot({path:join(shots,"beginner-playing.png")});
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:40000});
  await expect(page.locator("#continueLesson")).toBeVisible();
  await expect(page.locator("#personalCaption")).toHaveText("First overlap appears.");
  await expect(page.locator("#personalStep")).toHaveText("Step 1 of 2");
  await expect(page.locator("#teachCount")).toHaveText("Step 1 of 2");
  await expect(page.locator("#teachPractice")).toHaveText("Trace the first edge slowly.");
  await expect(page.locator("#chapters [aria-current=true]")).toContainText("Clip 1 / Pass 2");
  await page.locator("#personalCaptions").uncheck();
  await expect(page.locator("#personalCaption")).toBeHidden();
  await page.locator("#personalCaptions").check();
  await expect(page.locator("#personalCaption")).toHaveText("First overlap appears.");
  await page.locator("#hideTeach").click();
  await expect(page.locator("#teachPanel")).toBeHidden();
  await page.locator("#hideTeach").click();
  await expect(page.locator("#teachCount")).toHaveText("Step 1 of 2");
  await expect(page.locator("#teachPractice")).toHaveText("Trace the first edge slowly.");
  await page.setViewportSize({width:560,height:520});
  for(const id of ["#personalCaption","#continueLesson","#replayStep","#store","#scrub"]){
    const box=await page.locator(id).boundingBox();
    expect(box).toBeTruthy();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y+box.height).toBeLessThanOrEqual(520);
  }
  await page.setViewportSize({width:1080,height:800});
  await page.locator("#viewer").screenshot({path:join(shots,"checkpoint.png")});
  await page.locator("#continueLesson").click();
  await expect(page.locator("#personalStep")).toContainText("Step 2",{timeout:15000});
  await expect(page.locator("#personalCaption")).toHaveText("Later overlap settles.",{timeout:15000});
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:40000});
  await expect(page.locator("#toggle")).toHaveText("Play again");
  await page.setViewportSize({width:560,height:520});
  for(const id of ["#personalCaption","#replayStep","#toggle","#store","#scrub"]){
    const box=await page.locator(id).boundingBox();
    expect(box).toBeTruthy();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y+box.height).toBeLessThanOrEqual(520);
  }
  await page.setViewportSize({width:1080,height:800});
  await page.locator("#viewer").screenshot({path:join(shots,"beginner-complete.png")});
  await page.locator("#store").click();
  await expect(page.locator("#store")).toHaveText("Saved ✓");
  const saved=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("howd.lesson.v1.")).map(k=>localStorage.getItem(k)));
  expect(saved).toHaveLength(1);
  expect(saved[0]).not.toMatch(/Draw the mark|opening mark|Keep the lines|"why"|"practice"|beginner|goal/i);
  const savedRecord=JSON.parse(saved[0]);
  expect(savedRecord.personalized.kind).toBe("personalized");
  const savedSource=savedRecord.clips.reduce((sum,clip)=>sum+(clip.end-clip.start),0)*savedRecord.repeat;
  expect(beginnerMax).toBeCloseTo(savedSource/savedRecord.rate,5);
  const clock=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
  let sourceOffset=0;
  savedRecord.clips.forEach((clip,chapter)=>{
    for(let pass=1;pass<=savedRecord.repeat;pass++){
      const label=chapterLabels[chapter*savedRecord.repeat+pass-1];
      expect(label.startsWith(clock(sourceOffset/savedRecord.rate))).toBe(true);
      expect(label).toContain(clock(clip.start)+" – "+clock(clip.end));
      sourceOffset+=clip.end-clip.start;
    }
  });
  await page.locator("#exitViewer").click();
  await expect(page.locator("#viewer")).toBeHidden();
  await expect.poll(()=>movie.evaluate(v=>({paused:v.paused,rate:v.playbackRate,scale:v.style.scale}))).toMatchObject({paused:true,rate:originalRate});
  expect(calls).toHaveLength(1);

  await page.locator("#level").selectOption("advanced");
  await expect(page.locator("#guideStatus")).toContainText("previous guide");
  await expect(page.locator("#personalLevel")).toHaveText("Beginner");
  await page.locator("#sendGuide").click();
  await expect(page.locator("#guideStatus")).toContainText("AI picks",{timeout:12000});
  expect(calls).toHaveLength(2);
  expect(calls[1].rgb).toBe(evidence.rgb);
  expect(calls[1].level).toBe("advanced");
  await expect(page.locator("#personalPlan")).toContainText("1×");
  await page.locator("#watchPersonal").click();
  await expect(page.locator("#personalPlayLevel")).toHaveText("ADVANCED");
  await expect.poll(()=>movie.evaluate(v=>v.playbackRate)).toBe(1);
  await expect.poll(()=>page.locator("#picture").evaluate(c=>{
    const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    return d.some((v,i)=>i%4===0 && v>8);
  })).toBe(true);
  await page.locator("#viewer").screenshot({path:join(shots,"advanced-playing.png")});
  await expect(page.locator("#practiceHold")).toBeVisible({timeout:30000});
  await page.locator("#toggle").scrollIntoViewIfNeeded();
  await page.locator("#viewer").screenshot({path:join(shots,"advanced-complete.png")});
  await page.locator("#exitViewer").click();
  expect(calls).toHaveLength(2);

  await page.locator("#library").click();
  await expect(page.locator("#saved article p")).toContainText(Math.floor(beginnerMax/60)+":"+String(Math.floor(beginnerMax%60)).padStart(2,"0"));
  await page.locator("#saved .primary").click();
  await expect(page.locator("#personalChrome")).toBeVisible();
  await expect(page.locator("#personalCaptions")).toBeChecked();
  await expect(page.locator("#teachChrome")).toBeHidden();
  await expect(page.locator("#watchStatus")).toContainText(/Playing from|Practice|Lesson complete/,{timeout:15000});
  await page.locator("#personalCaptions").uncheck();
  await page.locator("#viewerTitle").fill("Saved without captions");
  await page.locator("#store").click();
  await expect(page.locator("#store")).toHaveText("Saved ✓");
  await page.locator("#exitViewer").click();
  await page.locator("#library").click();
  await page.locator("#saved article").filter({hasText:"Saved without captions"}).locator(".primary").click();
  await expect(page.locator("#personalCaptions")).not.toBeChecked();
  await expect(page.locator("#personalCaption")).toBeHidden();
  await page.locator("#exitViewer").click();
  expect(calls).toHaveLength(2);

  await page.locator("#captions").uncheck();
  await page.locator("#watch").click();
  await expect(page.locator("#personalChrome")).toBeHidden();
  await expect(page.locator("#teachChrome")).toBeHidden();
  await page.locator("#exitViewer").click();
  expect(calls).toHaveLength(2);
  console.log("Packaged personalized overlap, both levels, save/reopen and request counts passed");
} finally {
  await context?.close();
  await stop();
  await rm(root,{recursive:true,force:true});
}
