import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--enable-unsafe-swiftshader",
    ...(process.env.SOFTWARE_GPU
      ? [
          "--enable-unsafe-webgpu",
          "--disable-gpu-watchdog",
          "--enable-features=Vulkan",
          "--use-vulkan=swiftshader",
        ]
      : []),
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1250, height: 820 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.log(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 600));
  });
  await page.goto(process.env.URL || "http://127.0.0.1:5173");
  await page.waitForSelector("#status[hidden]", {
    state: "attached",
    timeout: 90000,
  });
  const id = process.argv[2] || "v3";
  if (process.env.CHARACTER) {
    await page.evaluate(
      () => delete document.querySelector("#stage").dataset.model,
    );
    await page.locator("#file").setInputFiles(process.env.CHARACTER);
    await page.waitForSelector("#stage[data-model]", { timeout: 90000 });
  }
  if (process.env.SOFTWARE_GPU)
    assert.equal(await page.locator("#gpu").innerText(), "WebGL 2");
  await page.screenshot({ path: "/tmp/" + id + ".png" });
  if (process.env.EXPORT) {
    await page.click("#export");
    await page.check("#reel");
    const file = page.waitForEvent("download", { timeout: 90000 });
    await page.click("#download");
    await (await file).saveAs("/tmp/" + id + ".glb");
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
