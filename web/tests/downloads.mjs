// Opt-in. Requires network access to Wikimedia Commons, ffmpeg and ffprobe on PATH.
import {chromium,expect} from "@playwright/test";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";

const folder=resolve("../extension");
const ctx=await chromium.launchPersistentContext("",{channel:"chromium",headless:true,acceptDownloads:true,
  args:["--disable-extensions-except="+folder,"--load-extension="+folder]});
try{
  const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const page=await ctx.newPage();
  page.on("pageerror",console.error);
  page.on("console",msg=>console.log(msg.text()));
  const files=[];
  page.on("download",file=>files.push(file));
  for(const id of ["unlisted123","93lMLEuxSLk","kgTkfebleCE"]){
    await page.goto(new URL("studio.html?tab=9999&v="+id,worker.url()).href);
    if(id==="unlisted123"){
      await expect(page.locator("#downloads")).toBeHidden();
      continue;
    }
    await expect(page.locator("#edited")).toBeDisabled();
    for(const mode of ["full","edited"]){
      if(mode==="edited"){
        await page.evaluate(async id=>{
          const {setupDownloads}=await import("./download.mjs");
          setupDownloads(id,()=>[{start:10,end:11},{start:100,end:101}]);
        },id);
      }
      await page.locator("#"+mode).click();
      await expect(page.locator("#exportStatus")).toContainText(/Download requested|Couldn’t/,{timeout:60000});
      await expect(page.locator("#exportStatus")).toContainText("Download requested");
      await expect.poll(()=>files.length).toBe(1);
      const file=files.shift();
      const path=await file.path();
      const probe=(...args)=>execFileSync("ffprobe",["-v","error",...args,"-of","csv=p=0",path],{encoding:"utf8"}).trim();
      const streams=probe("-show_entries","stream=codec_type");
      expect(streams).toContain("video");
      const duration=parseFloat(probe("-select_streams","v","-show_entries","packet=pts_time").split("\n").at(-1));
      console.log(file.suggestedFilename(),streams,duration);
      if(mode==="edited"){
        expect(streams).not.toContain("audio");
        expect(duration).toBeCloseTo(1.96,2);
        execFileSync("ffmpeg",["-v","error","-xerror","-i",path,"-f","null","-"]);
      }else {
        expect(streams).toContain("audio");
        expect(duration).toBeGreaterThan(155);
      }
    }
  }
}finally{await ctx.close();}
