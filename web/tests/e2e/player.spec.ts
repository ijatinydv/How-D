import { test, expect, type Page } from "@playwright/test";

async function calibration(page: Page) {
  await page.goto("/demo/?lesson=calibration");
  await expect(page.getByRole("heading",{name:"calibration"})).toBeVisible();
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
}

test("plays both calibration marks, interrupts and edits a lesson", async ({page}) => {
  await calibration(page);
  const frame = page.getByRole("button",{name:/Select an area/});
  const bounds = (await frame.boundingBox())!;
  const point = (x:number,y:number) => ({x:x*bounds.width,y:y*bounds.height});
  const video = page.locator("video");
  const current = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await frame.click({position:point(.16,.33)});
  await expect(page.getByText("1 of 1 clips", {exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect.poll(current).toBeGreaterThanOrEqual(2.4);
  await frame.click({position:point(.79,.61)});
  await expect(video).toHaveJSProperty("paused", true);
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect.poll(current).toBeGreaterThanOrEqual(13.4);
  await expect(page.getByRole("button",{name:"Replay"})).toBeVisible();
  expect(await current()).toBeLessThan(14.86);
  await page.getByRole("button",{name:"Clear selection"}).click();
  await frame.click({position:point(.5,.5)});
  await expect(page.getByText(/No edits here/)).toBeVisible();
  const area = (await frame.boundingBox())!;
  await page.mouse.move(area.x + 24,area.y + 24);
  await page.mouse.down();
  await page.mouse.move(area.x+area.width-24,area.y+area.height-24);
  await page.mouse.up();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await page.getByLabel("Include clip 2").uncheck();
  await page.getByLabel("Playback speed").selectOption("1.5");
  await page.getByRole("button",{name:"Play selected clips"}).click();
  await expect(page.getByRole("button",{name:"Replay"})).toBeVisible();
  expect(await current()).toBeGreaterThanOrEqual(3.59);
  expect(await current()).toBeLessThan(4);
  await expect(video).toHaveJSProperty("playbackRate",1.5);
  await page.getByRole("button",{name:"Source at 00:13"}).click();
  await expect.poll(current).toBeGreaterThanOrEqual(13.4);
  await page.getByRole("button",{name:"Pause"}).click();
  await expect(video).toHaveJSProperty("paused",true);
  await page.getByRole("button",{name:"Final frame"}).click();
  await page.getByRole("button",{name:"Clear selection"}).click();
  await frame.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/No edits here/)).toBeVisible();
});

test("hides the calibration fixture from the public recording list", async ({page}) => {
  await page.goto("/demo/?lesson=portrait");
  await expect(page.getByRole("heading",{name:"Portrait in layers"})).toBeVisible();
  await expect(page.getByLabel("Recording",{exact:true}).locator("option")).toHaveText(["Portrait in layers","Travel card","Linear equations"]);
});

test("portrait eye retrieves repeated edits and skips hair", async ({page}) => {
  await page.goto("/demo/?lesson=portrait");
  await page.getByLabel("Recording",{exact:true}).selectOption("portrait");
  await page.getByRole("button",{name:"Eye",exact:true}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(4);
  await expect(page.getByText("AI · reviewed", {exact:false})).toHaveCount(4);
  await expect(page.getByRole("button", {name:/almond-shaped eye/})).toBeVisible();
  await expect(page.getByRole("button", {name:/white highlight/})).toBeVisible();
  await page.getByRole("button", {name:/Show base layers/}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(6);
  await expect(page.getByText("Author · reviewed", {exact:false})).toHaveCount(2);
  await page.getByRole("button", {name:/Hide base layers/}).click();
  await expect(page.getByRole("button",{name:"Source at 00:53"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Source at 00:41"})).toHaveCount(0);
  await page.getByRole("button",{name:"Play selected clips"}).click();
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(21);
  await page.getByRole("button",{name:"Clear selection"}).click();
  await expect(page.locator("video")).toHaveJSProperty("paused",true);
});

test("mobile touch selects at double pixel density", async ({browser, baseURL}) => {
  const page = await browser.newPage({baseURL,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  try {
    await calibration(page);
    const frame = page.getByRole("button",{name:/Select an area/});
    const rect = (await frame.boundingBox())!;
    await frame.tap({position:{x:rect.width*.16,y:rect.height*.33}});
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { await page.close(); }
});

test("button replays the full properties panel and omits unrelated settings", async ({page}) => {
  await page.goto("/demo/?lesson=portrait");
  await page.getByLabel("Recording", {exact:true}).selectOption("button");
  const frame = page.getByRole("button",{name:/Select an area/});
  const bounds = (await frame.boundingBox())!;
  await frame.click({position:{x:bounds.width*0.374,y:bounds.height*0.724}});
  const radius = page.getByRole("button",{name:/Set the corner radius to 44/});
  await expect(radius).toBeVisible();
  await expect(page.getByText("Panel setting")).toHaveCount(1);
  await expect(page.getByText(/Set the font size/)).toHaveCount(0);
  await page.getByLabel("Playback speed").selectOption("0.5");
  await radius.click();
  await expect.poll(() => page.locator("video").evaluate((v:HTMLVideoElement) => v.currentTime)).toBeGreaterThan(35.4);
  await expect(frame.locator('[aria-hidden="true"]')).toHaveCount(0);
  await page.getByRole("button",{name:"Hide related controls"}).click();
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  await expect(radius).toHaveCount(0);
  await expect(page.getByText(/Round the four corners/)).toBeVisible();
  await page.getByRole("button",{name:"Show related controls"}).click();
  await expect(radius).toBeVisible();
  await page.getByRole("button",{name:"Title", exact:true}).click();
  await expect(radius).toHaveCount(0);
});

test("equation prerequisites respect columns, show ink and switch off", async ({page}) => {
  await page.goto("/demo/?lesson=portrait");
  await page.getByLabel("Recording", {exact:true}).selectOption("equation");
  const frame = page.getByRole("button",{name:/Select an area/});
  const bounds = (await frame.boundingBox())!;
  await frame.click({position:{x:bounds.width*.125,y:bounds.height*.81}});
  await expect(page.getByText("Previous equation",{exact:true})).toHaveCount(2);
  await expect(page.getByText("Operation",{exact:true})).toHaveCount(2);
  await expect(page.getByRole("checkbox")).toHaveCount(5);
  const ink = page.getByAltText("Original board notation");
  await expect(ink).toHaveCount(5);
  await expect.poll(() => ink.evaluateAll(images => images.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect(page.getByText(/3y|y = 5/)).toHaveCount(0);
  await page.getByRole("button",{name:"Hide previous steps"}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByText(/x = 4/)).toBeVisible();
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect.poll(()=>page.locator("video").evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(50);
  await page.getByRole("button",{name:"Show previous steps"}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(5);
  await page.getByRole("button",{name:"Solve y",exact:true}).click();
  await expect(page.getByText(/y = 5/)).toBeVisible();
  await expect(page.getByText(/2x|x = 4/)).toHaveCount(0);
  await expect(page.getByText("Previous equation",{exact:true})).toHaveCount(2);
  await page.getByRole("button",{name:"First row",exact:true}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
});
