import {test,expect} from "@playwright/test";

test("explore a crop without selecting, then trace it across recordings",async({page})=>{
  await page.goto("/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const frame=page.getByRole("button",{name:/Select an area/});
  await expect(page.getByLabel("YouTube link")).toBeHidden();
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
