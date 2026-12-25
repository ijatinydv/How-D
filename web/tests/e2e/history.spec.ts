import {test,expect} from "@playwright/test";

test("keyboard history changes only the selected area and returns to the source", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/demo/?lesson=portrait");
  await page.getByRole("button",{name:"Eye",exact:true}).click();
  await page.getByRole("button",{name:"Region history"}).click();
  const slider = page.getByRole("slider");
  const crop = page.locator("canvas[data-frame]");
  const pixels = () => crop.evaluate((c:HTMLCanvasElement)=>{
    const {width:w,height:h} = c;
    const rgba = c.getContext("2d")!.getImageData(0,0,w,h).data;
    let sum = 0, outside = 0;
    for(let i=0;i<rgba.length;i+=4) {
      if(!rgba[i+3]) continue;
      const x=i/4%w, y=Math.floor(i/4/w);
      if(x<Math.round(.4*w)||x>=Math.round(.475*w)||y<Math.round(.43*h)||y>=Math.round(.51*h)) outside++;
      sum+=rgba[i]+rgba[i+1]+rgba[i+2];
    }
    return {sum,outside};
  });
  const first = await pixels();
  expect(first.outside).toBe(0);
  expect(first.sum).toBeGreaterThan(0);
  await slider.press("End");
  await expect.poll(async()=> (await pixels()).sum).not.toBe(first.sum);
  expect((await pixels()).outside).toBe(0);
  await slider.press("Home");
  await expect.poll(pixels).toEqual(first);
  await page.getByRole("button",{name:"Play lesson"}).click();
  await expect(slider).toHaveCount(0);
  await expect(page.locator("video")).toHaveJSProperty("paused",false);
});
