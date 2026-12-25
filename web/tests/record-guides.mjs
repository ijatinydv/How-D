// Operator-reviewed, live two-level capture. Never run as part of the offline suite.
import {expect} from "@playwright/test";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {rgb} from "../../extension/evidence.mjs";

const endpoint="https://howd.onrender.com/v2/tutor";
const goal="How can I make the upper lashes look fuller while keeping the lines separate?";
const levels=["beginner","advanced"];

export async function recordGuides(panel,video,ranges){
  const dir="../.cache/guides-"+Date.now();
  await mkdir(dir);
  console.log("Review",dir,ranges);
  const el=id=>panel.locator("#"+id);
  await el("goal").fill(goal);
  await panel.locator("#tutor summary").filter({hasText:"Preview"}).click();
  const canvas=panel.locator("#comparison canvas");
  await expect(canvas).toBeVisible();
  await el("teach").check();
  const image=await canvas.evaluate(rgb);
  const png=await canvas.evaluate(c=>c.toDataURL().split(",")[1]);
  await writeFile(dir+"/review.png",Buffer.from(png,"base64"));
  const rows=await canvas.evaluate(c=>c.height/144);
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThanOrEqual(6);
  let count=0,active=null,completed=0;
  await panel.route(endpoint,async route=>{
    const body=route.request().postDataJSON();
    if(!active || levels[count]!==active || body.level!==active || body.goal!==goal ||
       body.rgb!==image || body.rows!==rows || body.teach!==true ||
       Object.keys(body).sort().join()!=="goal,level,rgb,rows,teach") return route.abort();
    count++;
    await route.continue();
  });
  console.log("After inspecting the pairs, write SEND TWO to",dir+"/approval.txt");
  await expect.poll(()=>readFile(dir+"/approval.txt","utf8").then(s=>s.trim()).catch(()=>""),{timeout:240000}).toBe("SEND TWO");
  await panel.selectOption("#rate",".5");
  for(const level of levels){
    await el("level").selectOption(level);
    await el("tutor").evaluate(n=>n.scrollIntoView({block:"start"}));
    await panel.screenshot({path:dir+"/"+level+"-form.png"});
    const response=panel.waitForResponse(r=>r.url()===endpoint && r.request().method()==="POST",{timeout:125000});
    active=level;
    await el("sendGuide").click();
    const result=await response;
    active=null;
    console.log(level,result.status());
    expect(result.ok()).toBe(true);
    const data=await result.json();
    console.log(level,JSON.stringify(data));
    await writeFile(dir+"/"+level+".json",JSON.stringify(data,null,2));
    if(!data.steps.length){console.warn(level,"No grounded steps");continue;}
    await expect(el("lesson").locator("article")).toHaveCount(data.steps.length);
    await expect(el("watchGuide")).toBeVisible();
    await el("watchGuide").click();
    try{
      await expect(el("teachLevel")).toHaveText(level.toUpperCase());
      if(!await el("teachTry").evaluate(d=>d.open)) await panel.locator("#teachTry summary").click();
      await el("viewer").evaluate(d=>d.scrollTop=95);
      console.log("Source chapters",await el("chapters").innerText());
      const end=Date.now()+110000;
      let last="",frames=0;
      const seen=new Set();
      while(Date.now()<end){
        const status=await el("watchStatus").innerText();
        if(last!==status) console.log(level,status);
        last=status;
        if(/Playing from|Replay complete/.test(status)){
          const note=await el("teachNotice").textContent();
          const step=data.steps.find(item=>note.endsWith(item.change));
          if(step) seen.add(step.row);
          await panel.screenshot({path:dir+"/"+level+"-"+Date.now()+".jpg",quality:93,timeout:4500});
          frames++;
        }
        if(/Replay complete|blocked|paused in|interrupted|retry when|unable to/i.test(status)) break;
        await panel.waitForTimeout(90);
      }
      console.log(level,frames,"frames; stopped",await video.evaluate(v=>v.currentTime));
      await panel.screenshot({path:dir+"/"+level+"-end.png"});
      await expect(el("watchStatus")).toHaveText("Replay complete.");
      expect(frames).toBeGreaterThan(2);
      expect(await video.evaluate(v=>v.paused)).toBe(true);
      console.log("Observed teaching rows",[...seen]);
      if(seen.size===data.steps.length) completed++;
    }finally{await el("exitViewer").click();}
  }
  expect(count).toBe(2);
  expect(completed).toBe(2);
  console.log("Two hosted requests with identical goal and RGB evidence",rows);
}
