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
  await page.goto(process.env.URL || "http://127.0.0.1:5173/?preset=beard");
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
  const id = process.argv[2] || "Beard";
  await capture(id);
  await page.click("#lipsView");
  await page.getByText("Act", { exact: true }).click();
  for (const [name, jawOpen, smile] of [
    ["rest", 0, 0],
    ["talk", 58, 47],
    ["smile", 10, 62],
  ]) {
    await page.evaluate(
      (values) => {
        for (const [key, value] of Object.entries(values)) {
          const e = document.getElementById(key);
          e.value = value;
          e.dispatchEvent(new Event("input"));
          e.dispatchEvent(new Event("change"));
        }
      },
      { jawOpen, smile },
    );
    await capture(id + name);
  }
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
