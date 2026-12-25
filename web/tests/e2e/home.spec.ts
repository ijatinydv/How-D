import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("interactive homepage downloads the release ZIP and opens demos",async({page})=>{
  await page.goto("/");
  const film=page.locator("video");
  await expect(film).toHaveJSProperty("muted",true);
  await expect.poll(()=>film.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0);
  await page.getByRole("button",{name:"Pause walkthrough"}).click();
  await expect(film).toHaveJSProperty("paused",true);
  const scrub=page.getByRole("slider",{name:"Walkthrough position"});
  await expect.poll(()=>scrub.evaluate((input:HTMLInputElement)=>Number(input.max))).toBeGreaterThan(20);
  await scrub.press("End");
  await page.getByRole("slider",{name:"Walkthrough position"}).press("Home");
  await expect.poll(()=>film.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeLessThan(1);
  await page.getByRole("button",{name:"Play walkthrough"}).click();
  await expect(film).toHaveJSProperty("paused",false);
  const pending=page.waitForEvent("download");
  await page.getByRole("link",{name:"Download extension"}).click();
  const file=await pending;
  expect(file.suggestedFilename()).toBe("howd-chrome.zip");
  expect((await readFile(await file.path())).equals(await readFile("../dist/howd-chrome.zip"))).toBe(true);
  await page.getByRole("link",{name:"Show demo"}).click();
  await expect(page.getByRole("button",{name:"Eye",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"HOW’D home"}).click();
  await expect(page.getByRole("heading",{level:1})).toBeVisible();
});

test("mobile link lookup handles unknown, invalid and indexed tutorials",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  await page.route("**/lessons/catalog.json",async route=>{
    const catalog=await (await route.fetch()).json();
    catalog.find((item:{id:string})=>item.id==="equation").youtubeId="Q_2345-6789";
    await route.fulfill({json:catalog});
  });
  await page.goto("/");
  const search=async(value:string)=>{
    await page.getByLabel("YouTube link").fill(value);
    await page.getByRole("button",{name:"Find lesson"}).click();
  };
  await search("https://youtu.be.example.com/other");
  await expect(page.getByText(/Use an https/)).toBeVisible();
  await search("https://youtu.be/nOJwZflOkEI?si=tracking");
  await expect(page.getByRole("link",{name:/Open on YouTube/})).toHaveAttribute("href","https://www.youtube.com/watch?v=nOJwZflOkEI");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await search("https://youtu.be/93lMLEuxSLk");
  await expect(page.getByText(/Full index included/)).toBeVisible();
  await search("https://www.youtube.com/watch?v=Q_2345-6789");
  await expect(page.getByRole("button",{name:"Solve x"})).toBeVisible();
});

test("reduced motion keeps the walkthrough paused and a missing film has a demo link",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.locator("video")).toHaveJSProperty("paused",true);
  await page.route("**/howd-in-action.mp4",route=>route.fulfill({status:404}));
  await page.reload();
  await expect(page.getByRole("link",{name:"Open the interactive demo"})).toHaveAttribute("href","/demo/");
});

test("all three field recordings play on demand, one at a time",async({page})=>{
  await page.setViewportSize({width:375,height:780});
  await page.goto("/demo/");
  await page.getByRole("link",{name:/Watch real tests/}).click();
  const gallery=page.locator("#recordings");
  await expect(gallery.locator("video")).toHaveCount(0);
  for(const [category,file] of [["art","inking"],["design","gradient"],["math","howd-in-action"]]){
    await gallery.getByRole("button",{name:new RegExp("Watch the "+category+" test")}).click();
    const film=gallery.locator("video");
    await expect(film).toHaveCount(1);
    await expect(film).toHaveAttribute("src","/"+file+".mp4");
    await expect.poll(()=>film.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0);
    await expect(film).toHaveJSProperty("controls",true);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
