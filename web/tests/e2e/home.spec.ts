import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("interactive homepage downloads the release ZIP and opens demos",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{level:1,name:/How’d they/})).toBeVisible();
  await expect(page.getByRole("img",{name:"Finished portrait with the eye selected"})).toBeVisible();
  await page.getByRole("button",{name:"Eye",exact:true}).click();
  await expect(page.getByRole("button",{name:"Play lesson"})).toBeVisible();
  const pending=page.waitForEvent("download");
  await page.getByRole("link",{name:"Download extension"}).first().click();
  const file=await pending;
  expect(file.suggestedFilename()).toBe("howd-chrome.zip");
  expect((await readFile(await file.path())).equals(await readFile("../dist/howd-chrome.zip"))).toBe(true);
  await page.getByRole("link",{name:"Watch the recordings"}).click();
  await expect(page.locator('video[src="/inking.mp4"]')).toBeVisible();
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

test("reduced motion still offers the live lesson and a missing catalog can retry",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Eye",exact:true})).toBeVisible();
  await page.route("**/lessons/catalog.json",route=>route.fulfill({status:404}));
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("could not be loaded");
  await page.unroute("**/lessons/catalog.json");
  await page.getByRole("button",{name:"Retry"}).click();
  await expect(page.getByRole("button",{name:"Eye",exact:true})).toBeVisible();
});

test("demo categories directly play real footage without loading fixtures",async({page})=>{
  await page.setViewportSize({width:375,height:780});
  const fixtures:string[]=[];
  page.on("request",r=>{if(r.url().includes("/lessons/")) fixtures.push(r.url());});
  await page.goto("/demo/");
  for(const [category,file] of [["Art","inking"],["Design","gradient"],["Math","howd-in-action"]]){
    const tab=page.getByRole("button",{name:category,exact:true});
    if(category!=="Art") await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed","true");
    const film=page.locator("video");
    await expect(film).toHaveCount(1);
    await expect(film).toHaveAttribute("src","/"+file+".mp4");
    await expect.poll(()=>film.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0);
    await expect(film).toHaveJSProperty("controls",true);
  }
  expect(fixtures).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole("link",{name:"Try it yourself"}).click();
  await expect(page).toHaveURL(/\/demo\/\?lesson=portrait/);
  await expect(page.getByRole("button",{name:"Eye",exact:true})).toBeVisible();
});
