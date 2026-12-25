import {test,expect} from "@playwright/test";

test("explore a crop without selecting, then trace it across recordings",async({page})=>{
  await page.goto("/demo/?lesson=portrait");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const frame=page.getByRole("button",{name:/Select an area/});
  await expect(button("Eye")).toBeVisible();
  await expect(page.getByLabel("YouTube link")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"YouTube",exact:true})).toHaveCount(0);
  await button("Eye").focus();
  await expect(frame.locator('[aria-hidden="true"]')).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByText("4 of 4 clips · 4.8s selected")).toBeVisible();
  await button("Design").click();
  await expect(button("Button")).toBeVisible();
  await button("Math").click();
  await button("Solve y").click();
  await expect(page.getByRole("checkbox")).toHaveCount(5);
  await button("Clear selection").click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("history zoom, step buttons and visible equation context",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/demo/?lesson=portrait");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href",/icon.svg/);
  await button("Eye").click();
  await button("Region history").click();
  await expect(button("Previous frame")).toBeDisabled();
  await button("Next frame").click();
  await expect(page.getByText("Edit 1 of 4")).toBeVisible();
  await expect.poll(()=>page.getByLabel("Magnified detail").evaluate((el:HTMLCanvasElement)=>el.width)).toBeGreaterThan(0);
  await button("Previous frame").click();
  await expect(page.getByText("Before the first edit")).toBeVisible();
  await button("Math").click();
  await button("Solve x").click();
  await button("Play lesson").click();
  await expect(page.getByText("1 / 5",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:/Select an area/}).locator('[aria-hidden="true"]')).toHaveCount(0);
});
