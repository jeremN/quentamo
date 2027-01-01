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
    process.env.URL || "http://127.0.0.1:5173/?preset=expression",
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
  await page.getByText("Act", { exact: true }).click();
  await page.click("#eyes");
  for (const [name, values] of [
    [
      "neutral",
      {
        folds: 94,
        browsUp: 0,
        browsOuterR: 0,
        smile: 0,
        cornerL: 0,
        squint: 0,
        cheekRaise: 0,
      },
    ],
    [
      "off",
      {
        folds: 0,
        browsUp: 58,
        browsOuterR: 14,
        smile: 43,
        cornerL: 26,
        squint: 40,
        cheekRaise: 35,
      },
    ],
    ["on", { folds: 94 }],
  ]) {
    await page.evaluate((values) => {
      for (const [key, value] of Object.entries(values)) {
        const e = document.getElementById(key);
        e.value = value;
        e.dispatchEvent(new Event("input"));
        e.dispatchEvent(new Event("change"));
      }
    }, values);
    await capture(process.argv[2] + name);
  }
  await page.click("#face");
  await capture(process.argv[2] + "portrait");
  if (process.env.EXPORT) {
    await page.click("#export");
    await page.check("#reel");
    const file = page.waitForEvent("download", { timeout: 120000 });
    await page.click("#download");
    await (await file).saveAs("/tmp/" + process.argv[2] + ".glb");
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
