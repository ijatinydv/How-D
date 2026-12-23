import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("interactive homepage downloads the release ZIP and opens demos",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Outline"}).click();
  await expect(page.getByRole("img",{name:/Eye illustration · Outline/})).toBeVisible();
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
