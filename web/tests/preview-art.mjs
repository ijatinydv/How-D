import {chromium} from "playwright";
import {expect} from "@playwright/test";

const browser = await chromium.launch({channel:process.env.HOWD_BROWSER || "chrome"});
try {
  const page = await browser.newPage();
  const origin = process.argv[2];
  await expect.poll(async()=>fetch(origin).then(r=>r.ok).catch(()=>false)).toBe(true);
  await page.goto(origin+"/demo/");
  await expect(page.getByRole("heading",{name:"calibration"})).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  const frame = page.getByRole("button",{name:/Select an area/});
  const {width,height} = await frame.boundingBox();
  await frame.click({position:{x:width*.16,y:height*.33}});
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect.poll(()=>page.locator("video").evaluate(v=>v.currentTime)).toBeGreaterThan(2.39);
  await expect(page.getByRole("button",{name:"Replay"})).toBeVisible();
} finally {
  await browser.close();
}
