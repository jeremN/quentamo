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
  await page.goto(
    process.env.URL || "http://127.0.0.1:5173/?preset=portrait&view=mouth",
  );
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
  await page.getByText("Act", { exact: true }).click();
  assert(await page.locator("#lipsView.active").count());
  for (const [name, smile, jaw] of [
    ["rest", 0, 0],
    ["open", 0, 100],
    ["smile", 85, 34],
  ]) {
    await set("cornerL", 0);
    await set("cornerR", 0);
    await set("smile", smile);
    await set("jawOpen", jaw);
    await capture(process.argv[2] + name);
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
