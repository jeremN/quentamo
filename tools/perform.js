import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 768 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e);
  console.log(e);
});
page.on("console", (m) => {
  if (["warning", "error"].includes(m.type()))
    console.log(m.text().slice(0, 350));
});
try {
  await page.goto(process.env.URL || "http://127.0.0.1:5173");
  await page.waitForSelector("#status[hidden]", {
    state: "attached",
    timeout: 60000,
  });
  async function capture(name) {
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    );
    await page.screenshot({ path: "/tmp/" + name + ".png" });
    console.log(name);
  }
  async function set(k, v) {
    await page.locator("#" + k).evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("input"));
      e.dispatchEvent(new Event("change"));
    }, v);
  }
  async function download(name) {
    await page.click("#export");
    const file = page.waitForEvent("download", { timeout: 60000 });
    await page.click("#download");
    await (await file).saveAs("/tmp/" + name + ".glb");
  }
  await capture("studio2");
  await page.click("#explore");
  await page.waitForFunction(
    () => document.querySelectorAll("#variants canvas").length === 6,
    null,
    { timeout: 90000 },
  );
  await capture("gallery");
  await page.click("#exitGallery");
  await download("Idle");
  await page.evaluate(() => (document.querySelector("#reel").checked = true));
  await download("Showcase");
  await page.evaluate(() => (document.querySelector("#reel").checked = false));
  await page.getByText("Act", { exact: true }).click();
  await set("smile", 86);
  await set("browsUp", 46);
  await capture("smile");
  await set("blinkLeft", 100);
  await set("blinkRight", 100);
  await capture("blink");
  await set("blinkLeft", 0);
  await set("blinkRight", 0);
  await set("jawOpen", 60);
  await capture("talk");
  await page.getByText("Pose", { exact: true }).click();
  for (const clip of ["Wave", "Walk"]) {
    await page.locator("#fields select").selectOption(clip);
    await set("timeline", 1.25);
    await capture(clip);
    await download(clip);
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
