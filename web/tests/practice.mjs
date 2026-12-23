// Real Chromium geometry and media clock, no network access or model calls.
import {chromium,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

const browser=await chromium.launch({channel:"chromium"});
try{
  const page=await browser.newPage({viewport:{width:800,height:600}});
  const module=await readFile("../extension/source.mjs","utf8");
  await page.route("**/*",route=>route.request().url().endsWith(".mjs")
    ? route.fulfill({contentType:"text/javascript",body:module})
    : route.fulfill({contentType:"text/html",body:'<body style="margin:0"><video style="width:800px;height:600px"></video></body>'}));
  await page.goto("http://localhost/watch?v=test");
  await page.evaluate(async()=>{
    window.api=await import("./source.mjs");
    const video=document.querySelector("video");
    const canvas=document.createElement("canvas");
    canvas.width=640;canvas.height=360;
    video.srcObject=canvas.captureStream(10);
    canvas.getContext("2d").fillRect(0,0,640,360);
    await video.play();
  });
  const setup=()=>page.evaluate(()=>window.api.presentLesson("test",{
    zoom:2,box:[.7,.2,.1,.1],rate:0,end:120,
    cues:[{start:0,end:120,text:"<img> hello"}]
  }));
  expect(await setup()).toEqual({ready:true});
  const caption=page.locator("[data-howd-caption]");
  await expect(caption).toHaveText("AI · <img> hello");
  await expect(caption.locator("img")).toHaveCount(0);
  const rect=await page.locator("video").boundingBox();
  expect(rect.width).toBe(1600);
  expect(rect.x).toBeCloseTo(-800,0);
  expect(rect.y).toBeCloseTo(-75,0);
  await page.locator("video").evaluate(v=>v.pause());
  await expect(caption).toHaveCount(0);
  await expect(page.locator("video")).toHaveCSS("scale","none");
  expect(await setup()).toEqual({ready:true});
  await page.evaluate(()=>history.replaceState(null,"","/watch?v=other"));
  await expect(caption).toHaveCount(0);
  await expect(page.locator("video")).toHaveCSS("clip-path","none");
  console.log("Zoom framing, literal captions, pause and navigation cleanup passed");
}finally{await browser.close();}
