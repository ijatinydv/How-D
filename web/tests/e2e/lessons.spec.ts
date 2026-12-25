import {expect, test} from "@playwright/test";

test("retry restores missing lesson and source", async ({page})=>{
  await page.route("**/lesson.json",route=>route.fulfill({status:404}),{times:1});
  await page.route("**/source.mp4",route=>route.fulfill({status:404}));
  await page.goto("/demo/?lesson=portrait");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("could not be loaded");
  await page.getByRole("button",{name:"Retry"}).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Video unavailable");
  await expect(page.getByRole("button",{name:"Play source"})).toBeDisabled();
  await page.unroute("**/source.mp4");
  await page.getByRole("button",{name:"Retry"}).click();
  await page.getByRole("button",{name:"Play source"}).click();
  await expect(page.locator("video")).toHaveJSProperty("paused",false);
});

for (const [id,preset] of [["portrait","Eye"],["button","Button"],["equation","Solve x"]]) {
  test(id+" mobile history and repeated source jumps",async ({page})=>{
    await page.setViewportSize({width:360,height:740});
    await page.goto("/demo/?lesson=portrait");
    await page.getByLabel("Recording",{exact:true}).selectOption(id);
    await page.getByRole("button",{name:preset,exact:true}).click();
    await page.getByRole("button",{name:"Region history"}).click();
    await expect(page.locator("canvas[data-frame]")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const links = page.getByRole("button",{name:/Source at/});
    await links.last().click();
    const clock = () => page.locator("video").evaluate((v:HTMLVideoElement)=>v.currentTime);
    await expect.poll(clock).toBeGreaterThan(1);
    const last = await clock();
    await links.first().click();
    await expect.poll(clock).toBeLessThan(last);
    await expect(page.getByRole("slider")).toHaveCount(0);
  });
}

test("warm selection and playback timings", async ({page,browser})=>{
  await page.goto("/demo/?lesson=portrait");
  await page.getByLabel("Recording",{exact:true}).selectOption("portrait");
  await page.getByRole("button",{name:"Eye",exact:true}).click();
  await expect.poll(()=>page.locator("video").evaluate((v:HTMLVideoElement)=>v.readyState)).toBeGreaterThan(0);
  const stats = await page.evaluate(async ()=>{
    const presets = Array.from(document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]"))
      .filter(b=>["Smile","Hair","Eye"].includes(b.innerText));
    if(presets.length!==3) throw Error("Missing presets");
    const samples:number[] = [];
    for(let i=0;i<33;i++){
      const button = presets[(i+1)%3];
      const start = performance.now();
      await new Promise<void>(resolve=>{
        const observer = new MutationObserver(()=>{
          if(button.getAttribute("aria-pressed")==="true"){
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(button,{attributes:true});
        button.click();
      });
      if(i>=3) samples.push(performance.now()-start);
      await new Promise(requestAnimationFrame);
    }
    const video = document.querySelector("video")!;
    const play = Array.from(document.querySelectorAll("button")).find(b=>b.innerText.includes("Play lesson"))!;
    const start = performance.now();
    await new Promise<void>(resolve=>{
      video.addEventListener("playing",()=>resolve(),{once:true});
      play.click();
    });
    return {p95:samples.sort((a,b)=>a-b)[28],playing:performance.now()-start};
  });
  console.log(browser.version(),stats);
  expect(stats.p95).toBeLessThan(100);
  expect(stats.playing).toBeLessThan(250);
});
