// Opt-in only. Test the published watch pages without altering the shipped manifest.
import {chromium,expect} from "@playwright/test";
import {readFile,writeFile,cp,mkdtemp,rm,mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";

await mkdir("../.cache",{recursive:true});
const root=await mkdtemp(resolve("../.cache/live-"));
const folder=join(root,"test-extension");
const launch=(extra=[])=>chromium.launchPersistentContext("",{
  channel:"chromium",headless:true,viewport:{width:1080,height:800},
  args:["--disable-extensions-except="+folder,"--load-extension="+folder,...extra]
});
// IDs here must stay out of the shipped index. Check the actual release catalog.
const newVideos=[
  // ID, last working frame, region center, observed edit time (seconds)
  ["QLBxmFuBR6g",49,.53,.48,31], // left eye of the cat
];
// Field cases use normal player playback. Never enable the paid flower fixture here.
const fieldCases={
  art:["ZUzMB2T0yC4",450,.20,.30,441], // upper lashes multiply between 437 and 444
  design:["0hfrKdCZ4eU",435,.312,.54,431], // white insert gains gradient between 426 and 435
  math:["OnPZAq1hAj8",215,.747,.74,209], // final -9 appears between 206 and 215
};
const field=process.env.HOWD_FIELD;
if(field){
  if(!Object.hasOwn(fieldCases,field) || process.env.HOWD_FLOWER_TUTOR==="1" || process.env.HOWD_ONLY)
    throw Error("Select one field case without paid inference or ID filters");
  newVideos.splice(0,newVideos.length,fieldCases[field]);
}
const published=process.env.HOWD_RECORD_HOSTED==="1";
if(published && (field!=="art" || process.env.HOWD_COMPARE_LEVELS || process.env.HOWD_QUICK!=="1"))
  throw Error("Hosted recording requires only the quick art case");
const compare=process.env.HOWD_COMPARE_LEVELS || "";
if(compare){
  if(!["mock","live"].includes(compare) || field!=="art" || process.env.HOWD_FLOWER_TUTOR==="1")
    throw Error("Compare levels only on the art field case");
  if(compare==="mock" && process.env.HOWD_ALLOW_INFERENCE==="1")
    throw Error("Mock comparison must not enable paid inference");
  if(compare==="live" && process.env.HOWD_ALLOW_INFERENCE!=="1")
    throw Error("Live comparison requires HOWD_ALLOW_INFERENCE=1");
}
const tutorRun=process.env.HOWD_FLOWER_TUTOR==="1";
if(tutorRun) newVideos.splice(0,newVideos.length,["yGoHPHs-TA0",113,.48,.516,26]);
const fresh=!!field || tutorRun || process.env.HOWD_NEW==="1" || newVideos.some(([id])=>id===process.env.HOWD_ONLY);
const scan=fresh || process.env.HOWD_TEST_SCAN==="1";
let context,tutor;
try{
  await cp(resolve(published ? "../.cache/published72" : "../extension"),folder,{recursive:true});
  if(fresh){
    const catalog=JSON.parse(await readFile(join(folder,"catalog.json"),"utf8"));
    for(const [id] of newVideos) expect(catalog[id]).toBeUndefined();
  }
  if(scan && !fresh) await writeFile(join(folder,"catalog.json"),"{}");
  const file=join(folder,"manifest.json");
  const manifest=JSON.parse(await readFile(file,"utf8"));
  manifest.host_permissions=["https://www.youtube.com/*"];
  if(published){
    expect(manifest.optional_host_permissions).toContain("https://howd.onrender.com/*");
    manifest.host_permissions.push("https://howd.onrender.com/*");
  }
  if(tutorRun || compare){
    manifest.host_permissions.push("http://127.0.0.1/*");
    delete manifest.optional_host_permissions;
  }
  await writeFile(file,JSON.stringify(manifest));
  context=await launch();
  const worker=()=>context.serviceWorkers()[0] || context.waitForEvent("serviceworker",{timeout:10000});
  const id=new URL((await worker()).url()).hostname;
  await context.close();
  if(tutorRun || compare){
    const {spawn}=await import("node:child_process");
    const {createInterface}=await import("node:readline");
    tutor=spawn(process.env.HOWD_PYTHON || "python",["../scripts/tutor_fixture.py",id,compare?"compare":"flower"],
      {stdio:["pipe","pipe","inherit"],windowsHide:true});
    const lines=createInterface({input:tutor.stdout});
    const {value}=await lines[Symbol.asyncIterator]().next();
    expect(Number(value)).toBeGreaterThan(0);
    const path=join(folder,"tutor.mjs");
    await writeFile(path,(await readFile(path,"utf8")).replace(":4175/",":"+Number(value)+"/"));
  }
  context=await launch(["--allowlisted-extension-id="+id]);
  const background=await worker();
  for(const [videoId,at,x,y,label,min,max] of fresh ? newVideos : [
    ["93lMLEuxSLk",145,.39,.33,"1:38",101.6,102.9],
    ["kgTkfebleCE",154,.415,.58,"2:23",150.6,151.8]
  ]){
    if(process.env.HOWD_ONLY && videoId!==process.env.HOWD_ONLY) continue;
    const source=await context.newPage();
    let panel;
    try{
      await source.goto("https://www.youtube.com/watch?v="+videoId+"&t="+at+"s",{waitUntil:"domcontentloaded",timeout:45000});
      const video=source.locator("video.html5-main-video").first();
      await expect.poll(()=>video.evaluate(v=>v.readyState,{timeout:5000}),{timeout:65000}).toBeGreaterThanOrEqual(2);
      const state=await video.evaluate(v=>{v.pause();return [v.currentTime,v.duration,!!v.closest(".ad-showing")];});
      console.log(videoId,await source.title(),state);
      expect(state[2]).toBe(false);
      await source.mouse.move(1050,770);
      await source.waitForLoadState("load",{timeout:15000}).catch(()=>{});
      const tab=await background.evaluate(async()=> (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
      const next=context.waitForEvent("page");
      await background.evaluate(({tab,videoId})=>chrome.windows.create({type:"popup",width:560,height:780,
        url:chrome.runtime.getURL("studio.html?tab="+tab+"&v="+videoId)}),{tab,videoId});
      panel=await next;
      panel.setDefaultTimeout(20000);
      if(scan) await expect(panel.locator("#scan")).toBeVisible({timeout:20000});
      else await expect(panel.locator("#start")).toHaveText("Use current frame");
      if(field){
        // Wait for the watch page to finish its initial autoplay before choosing the frame.
        await video.evaluate(v=>{v.muted=true;v.pause();});
        await expect.poll(()=>video.evaluate(v=>v.paused && !v.seeking && v.readyState>=2),
          {timeout:15000}).toBe(true);
      }
      await video.evaluate(async(v,at)=>{
        v.pause();
        if(Math.abs(v.currentTime-at)>.25){
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error("Initial seek timed out")),20000);
            v.addEventListener("seeked",()=>{clearTimeout(timer);resolve();},{once:true});
            v.currentTime=at;
          });
        }
      },at);
      expect(Math.abs(await video.evaluate(v=>v.currentTime)-at)).toBeLessThan(.5);
      if(field) await video.evaluate(v=>{v.playbackRate=2;});
      if(scan){
        source.on("framenavigated",frame=>{
          if(frame===source.mainFrame()) console.log("Playback navigation",new URL(frame.url()).searchParams.get("t"));
        });
        const monitor=setInterval(async()=>{
          try{
            console.log("Scan",await panel.locator("#stats").textContent({timeout:500}),await panel.locator("#status").textContent({timeout:1000}),
              await video.evaluate(v=>[v.currentTime,v.readyState,v.paused,v.playbackRate,v.duration,!!v.closest(".ad-showing"),!!v.closest(".ad-interrupting")],null,{timeout:500}));
          }catch{}
        },15000);
        monitor.unref();
        panel.on("close",()=>clearInterval(monitor));
        const started=Date.now();
        await panel.locator(process.env.HOWD_QUICK==="1" ? "#quick" : "#scan").click();
        await expect(panel.locator("#scanning")).toBeVisible({timeout:12000});
        await expect(panel.locator("#scanning")).toBeHidden({timeout:Math.max(300000,at*1200+45000)});
        clearInterval(monitor);
        console.log("Scan seconds",(Date.now()-started)/1000);
        console.log("Unindexed",await panel.locator("#stats").textContent(),await panel.locator("#status").textContent());
        await expect(panel.locator("#status")).toContainText("Scan complete");
        await expect.poll(()=>video.evaluate(v=>v.currentTime)).toBeCloseTo(at,0);
        await video.evaluate(v=>{v.playbackRate=1;});
      }else await panel.locator("#start").click();
      if(fresh) await expect(panel.locator("#downloads")).toBeHidden();
      else await expect(panel.locator("#full")).toBeEnabled();
      if(!scan) await expect(panel.locator("#stats")).toContainText("Full lesson",{timeout:20000});
      const view=panel.locator("#view"),box=await view.boundingBox();
      await view.click({position:{x:box.width*x,y:box.height*y}});
      await panel.screenshot({path:"../.cache/live-"+videoId+".png",fullPage:true});
      if(fresh) await view.screenshot({path:"../.cache/arrival-"+videoId+".jpg"});
      const rows=panel.locator("#list .row");
      const target=fresh ? label : videoId==="93lMLEuxSLk"?99.6:145;
      const ranges=await rows.locator("button:first-of-type").allTextContents();
      if(published){
        const {recordGuides}=await import("./record-guides.mjs");
        await recordGuides(panel,video,ranges);
        continue;
      }
      if(compare){
        console.log(compare==="mock" ? "MOCK comparison · not a live AI result" : "LIVE comparison · authorized OpenAI calls");
        console.log("Raw matches",ranges);
        await panel.locator("#goal").fill("How can I make the upper lashes look fuller while keeping the lines separate?");
        await panel.locator("#tutor summary").filter({hasText:"Preview"}).click();
        if(!await panel.locator("#comparison canvas").count()){
          console.log("COMPARE failure · preview missing valid pairs");
          throw Error("No complete comparison pair");
        }
        await panel.locator("#teach").check();
        const evidence={goal:await panel.locator("#goal").inputValue(),rows:await panel.locator("#comparison canvas").count()};
        for(const level of ["beginner","advanced"]){
          await panel.locator("#level").selectOption(level);
          if(level==="advanced"){
            await expect(panel.locator("#guideStatus")).toContainText(/previous guide|AI picks|Send again/);
          }
          await panel.locator("#sendGuide").click();
          await expect(panel.locator("#guideStatus")).toContainText(/AI picks|No clear match/,{timeout:50000});
          const guide=await panel.locator("#lesson").innerText();
          console.log(level,guide);
          await writeFile("../.cache/compare-"+compare+"-"+level+".txt",level+"\n"+guide);
          if(await panel.locator("#watchGuide").isVisible()){
            await panel.locator("#watchGuide").click();
            await expect(panel.locator("#teachChrome")).toBeVisible({timeout:15000});
            await expect(panel.locator("#teachLevel")).toHaveText(level.toUpperCase());
            console.log(level,"panel",await panel.locator("#teachPanel").innerText());
            await panel.locator("#viewer").screenshot({path:"../.cache/compare-"+compare+"-"+level+".png"});
            await panel.locator("#exitViewer").click();
          }
          if(compare==="mock" && await panel.locator("#watchPersonal").isVisible()){
            await panel.locator("#watchPersonal").click();
            await expect(panel.locator("#personalChrome")).toBeVisible({timeout:15000});
            await expect(panel.locator("#personalPlayLevel")).toHaveText(level.toUpperCase());
            console.log(level,"personalized mock playback · mechanics only if the mock row is unrelated");
            await panel.locator("#viewer").screenshot({path:"../.cache/compare-mock-personal-"+level+".png"});
            await panel.locator("#exitViewer").click();
          }
        }
        console.log("COMPARE evidence lock",evidence);
        continue;
      }
      if(tutorRun){
        console.log("Raw matches",ranges);
        await panel.locator("#goal").fill("How can I draw the texture in the center of this flower?");
        await panel.locator("#tutor summary").filter({hasText:"Preview"}).click();
        const png=await panel.locator("#comparison canvas").evaluate(canvas=>canvas.toDataURL().split(",")[1]);
        await writeFile("../.cache/flower-pairs.png",Buffer.from(png,"base64"));
        await panel.locator("#sendGuide").click();
        await expect(panel.locator("#guideStatus")).toContainText("AI picks",{timeout:50000});
        await panel.locator("#lesson article").filter({hasText:"BEST MATCH"}).locator("summary").click();
        const guide=await panel.locator("#lesson").innerText();
        console.log(guide);
        await panel.locator("#lesson").screenshot({path:"../.cache/flower-guide.png"});
        await panel.locator("#lesson .primary").click();
        await expect(panel.locator("#status")).toHaveText("Replay complete.",{timeout:60000});
        const end=await video.evaluate(v=>v.currentTime);
        console.log("Top replay stopped",end);
        expect(await video.evaluate(v=>v.paused)).toBe(true);
        expect(end).toBeGreaterThanOrEqual(24);
        expect(end).toBeLessThan(32);
        const top=await panel.locator("#lesson article").filter({hasText:"BEST MATCH"}).innerText();
        expect(top).toMatch(/center|centre|circle/i);
        expect(top).not.toMatch(/zig.?zag|without lifting|continuous stroke|cross.?hatch|lattice|crisscross/i);
        continue;
      }
      const n=ranges.findIndex(text=>{
        const [start,end]=Array.from(text.matchAll(/(\d+):(\d+)/g),m=>Number(m[1])*60+Number(m[2]));
        return field ? start<=target && end>=target : start<=target+1 && end>=target-1;
      });
      if(scan) console.log("Scanned matches",ranges.length,ranges.slice(-10));
      if(scan){
        expect(n).toBeGreaterThanOrEqual(0);
        await expect(rows.nth(n).locator("input")).toBeChecked();
      }
      const row=scan ? rows.nth(n) : rows.filter({hasText:label});
      await row.locator(".solo").click();
      if(!fresh) await expect(panel.locator("#edited")).toBeEnabled();
      const practice=process.env.HOWD_PRACTICE==="1";
      if(practice){
        await panel.selectOption("#rate",".5");
        await panel.selectOption("#zoom","2");
        await panel.selectOption("#repeat","2");
      }
      await panel.locator("#play").click();
      if(practice){
        for(const pass of [1,2]){
          await expect(panel.locator("#position")).toContainText("Pass "+pass+" of 2",{timeout:60000});
          await expect(panel.locator("#status")).toContainText("Playing from",{timeout:50000});
          await expect(video).toHaveCSS("scale","2");
          await expect.poll(()=>video.evaluate(v=>v.playbackRate)).toBe(.5);
          console.log("Live practice pass",pass,await video.evaluate(v=>v.currentTime));
        }
      }
      if(fresh){
        await expect(panel.locator("#status")).toContainText("Playing from",{timeout:45000});
        await video.screenshot({path:"../.cache/replay-"+videoId+".jpg"});
      }
      await expect(panel.locator("#status")).toHaveText(/Replay complete|Playback blocked|buffering|interrupted|paused in/, {timeout:55000});
      await expect(panel.locator("#status")).toHaveText("Replay complete.",{timeout:1500});
      await expect.poll(()=>video.evaluate(v=>v.paused)).toBe(true);
      if(practice){
        await expect(video).toHaveCSS("scale","none");
        await expect.poll(()=>video.evaluate(v=>v.playbackRate)).toBe(1);
      }
      console.log("Replay URL",source.url());
      const time=await video.evaluate(v=>v.currentTime);
      console.log("Ended",time);
      if(process.env.HOWD_VIEWER==="1"){
        await panel.selectOption("#rate",".5");
        await panel.locator("#watch").click();
        const status=panel.locator("#watchStatus");
        await expect(status).toContainText("Playing from",{timeout:50000});
        await expect.poll(()=>panel.locator("#picture").evaluate(c=>
          c.getContext("2d").getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3 && v>90)
        )).toBe(true);
        await panel.locator("#viewerTitle").fill("Window study");
        await panel.locator("#store").click();
        await expect(panel.locator("#store")).toHaveText("Saved ✓");
        await panel.locator("#viewer").screenshot({path:"../.cache/studio-"+videoId+".png"});
        await expect(status).toHaveText("Replay complete.",{timeout:30000});
        await panel.locator("#exitViewer").click();
        await panel.locator("#library").click();
        await panel.locator("#saved .primary").click();
        await expect(status).toContainText("Playing from",{timeout:50000});
        await expect(status).toHaveText("Replay complete.",{timeout:30000});
        console.log("Saved tutorial replay stopped",await video.evaluate(v=>v.currentTime));
      }
      if(scan){
        const [,end]=Array.from(ranges[n].matchAll(/(\d+):(\d+)/g),m=>Number(m[1])*60+Number(m[2]));
        expect(time).toBeGreaterThanOrEqual(end);
        expect(time).toBeLessThan(end+2);
      }else{
        expect(time).toBeGreaterThan(min);
        expect(time).toBeLessThan(max);
      }
    }catch(error){
      console.error(videoId,error.message.slice(0,440),panel && await panel.locator("#status").textContent().catch(()=>""));
      console.log(await source.evaluate(()=>([innerWidth,innerHeight,document.querySelector("video")?.getBoundingClientRect().toJSON()])).catch(()=>[]));
      process.exitCode=1;
    }finally{
      await panel?.close();
      await source.close();
    }
  }
}finally{
  tutor?.stdin.end();
  await context?.close();
  await rm(root,{recursive:true,force:true});
}
