import {expect,test,type Page} from "@playwright/test";

// The test catalog and iframe are injected only in this browser context.
const fake = `
window.YT = { Player: class {
  constructor(target, options){
    this.events=options.events;
    this.frame=document.createElement("iframe");
    this.frame.title="Test embed";
    this.frame.width=options.width;
    this.frame.height=options.height;
    target.replaceWith(this.frame);
    queueMicrotask(()=>this.events.onReady());
  }
  cueVideoById(range){
    this.frame.dataset.id=range.videoId;
    this.frame.dataset.start=range.startSeconds;
    this.time=range.startSeconds;
  }
  loadVideoById(range){this.cueVideoById(range); this.playVideo();}
  getDuration(){return 60;}
  getCurrentTime(){return this.time;}
  playVideo(){
    if(!this.attempted){
      this.attempted=true;
      this.events.onAutoplayBlocked();
    }else this.events.onStateChange({data:1});
  }
  pauseVideo(){this.events.onStateChange({data:2});}
  destroy(){this.frame.remove();}
}};
window.onYouTubeIframeAPIReady();`;

async function prepare(page:Page, failFirst=false){
  const remote:string[]=[];
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="127.0.0.1"){
      if(url.pathname!=="/lessons/catalog.json") return route.continue();
      const catalog=await (await route.fetch()).json();
      catalog.find((e:{id:string})=>e.id==="portrait").youtubeId="A_1234-5678";
      return route.fulfill({json:catalog});
    }
    remote.push(url.href);
    if(url.href!=="https://www.youtube.com/iframe_api" || (failFirst && remote.length===1)) return route.abort();
    return route.fulfill({contentType:"application/javascript",body:fake});
  });
  await page.goto("/demo/?lesson=portrait");
  await page.getByLabel("Recording",{exact:true}).selectOption("equation");
  await expect(page.getByRole("button",{name:"Solve x"})).toBeVisible();
  await page.getByRole("button",{name:"YouTube",exact:true}).click();
  const link=page.getByLabel("YouTube link");
  await link.fill("https://youtu.be/abcdefghijk");
  await page.getByRole("button",{name:"Find lesson"}).click();
  await expect(page.getByText(/No indexed match/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Solve x"})).toBeVisible();
  await link.fill("https://www.youtube.com/watch?v=A_1234-5678&t=43");
  await page.getByRole("button",{name:"Find lesson"}).click();
  await page.getByRole("button",{name:"Eye",exact:true}).click();
  await expect(page.getByRole("button",{name:"Load YouTube"})).toBeVisible();
  expect(remote).toEqual([]);
  return remote;
}

test("opt-in on mobile, blocked playback and reselection cleanup",async ({page})=>{
  await page.setViewportSize({width:360,height:760});
  const remote=await prepare(page);
  await page.getByLabel("Include clip 1").uncheck();
  await page.getByRole("button",{name:"Load YouTube"}).click();
  const frame=page.locator('iframe[title="Test embed"]');
  await expect(frame).toHaveAttribute("data-id","A_1234-5678");
  expect(Number(await frame.getAttribute("data-start"))).toBeGreaterThan(22);
  expect(remote).toEqual(["https://www.youtube.com/iframe_api"]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button",{name:"Play clips on YouTube"}).click();
  await page.getByRole("button",{name:"Try YouTube play again"}).click();
  await expect(page.getByText("Playing selected clips on YouTube")).toBeVisible();
  await page.getByRole("button",{name:"Hair",exact:true}).click();
  await expect(frame).toHaveCount(0);
  await page.getByRole("button",{name:"Load YouTube"}).click();
  await expect(frame).toBeVisible();
  await page.getByLabel("Recording",{exact:true}).selectOption("button");
  await expect(frame).toHaveCount(0);
});

test("script failure supports retry and local playback",async ({page})=>{
  const remote=await prepare(page,true);
  await page.getByRole("button",{name:"Load YouTube"}).click();
  await page.getByRole("button",{name:"Retry YouTube"}).click();
  await expect(page.getByRole("button",{name:"Play clips on YouTube"})).toBeVisible();
  expect(remote).toHaveLength(2);
  await page.getByRole("button",{name:"Return to local player"}).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect(page.locator("video")).toHaveJSProperty("paused",false);
});

test("an embed error leaves the original lesson usable",async ({page})=>{
  await prepare(page);
  await page.route("https://www.youtube.com/iframe_api",route=>route.fulfill({
    contentType:"application/javascript",
    body:fake.replace("this.events.onReady()","this.events.onError({data:101})")
  }));
  await page.getByRole("button",{name:"Load YouTube"}).click();
  await expect(page.getByText(/Unable to play the matching video/)).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect(page.locator("video")).toHaveJSProperty("paused",false);
  await expect(page.getByRole("button",{name:"Retry YouTube"})).toHaveCount(0);
});
