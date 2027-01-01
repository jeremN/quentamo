import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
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
  await page.goto(process.env.URL || "http://127.0.0.1:5173/?preset=backlight");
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
  const id = process.argv[2] || "Skin";
  await page.getByText("Look", { exact: true }).click();
  for (const [name, settings] of [
    ["off", [0, 0, 0]],
    ["on", [77, 98, 53]],
  ]) {
    await page.evaluate((values) => {
      delete document.querySelector("#stage").dataset.model;
      for (const [i, key] of [
        "diffusion",
        "translucency",
        "perfusion",
      ].entries()) {
        const input = document.getElementById(key);
        input.value = values[i];
        input.dispatchEvent(new Event("input"));
        input.dispatchEvent(new Event("change"));
      }
    }, settings);
    await page.waitForSelector("#stage[data-model]", { timeout: 90000 });
    await capture(id + name);
  }
  await page.click("#light");
  await capture(id + "cool");
  if (process.env.EXPORT) {
    await page.click("#export");
    await page.check("#reel");
    const file = page.waitForEvent("download", { timeout: 120000 });
    await page.click("#download");
    await (await file).saveAs("/tmp/" + id + ".glb");
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
