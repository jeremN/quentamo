import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    ...(process.env.GPU
      ? [
          "--enable-unsafe-webgpu",
          "--use-angle=vulkan",
          "--enable-features=Vulkan",
        ]
      : []),
  ],
});
const page = await browser.newPage({ viewport: { width: 1250, height: 820 } });
page.on("pageerror", console.error);
page.on("requestfailed", (r) => console.log(r.url(), r.failure()));
page.on("console", (m) => {
  if (["warning", "error"].includes(m.type()))
    console.log(m.text().slice(0, 400), m.location());
  for (const a of m.args())
    a.evaluate((x) => x.stack)
      .then((x) => x && console.log(x))
      .catch(() => {});
});
try {
  await page.goto(process.env.URL || "http://127.0.0.1:5173");
  await page.waitForSelector("#status[hidden]", {
    state: "attached",
    timeout: 30000,
  });
  console.log(await page.innerText("#gpu"));
  if (process.env.GPU) {
    await page.screenshot({ path: "/tmp/gpu.png" });
    await browser.close();
    process.exit(0);
  }
  await page.screenshot({ path: "/tmp/form.png" });
  await page.click("#export");
  const dl = page.waitForEvent("download");
  await page.click("#download");
  await (await dl).saveAs("/tmp/Silas.glb");
  for (let i = 0; i < 5; i++) {
    await page.locator("#presets button").nth(i).click();
    await page.waitForFunction(
      (i) =>
        document.querySelector("#stage").dataset.model ===
        document.querySelectorAll("#presets button")[i].title,
      i,
    );
    await page.screenshot({
      path: "/tmp/p" + i + ".jpg",
      clip: { x: 284, y: 150, width: 480, height: 480 },
    });
    if (process.env.QUICK) continue;
    await page.click("#body");
    await page.waitForTimeout(450);
    await page.screenshot({
      path: "/tmp/b" + i + ".jpg",
      clip: { x: 300, y: 115, width: 446, height: 664 },
    });
    await page.click("#face");
  }
} finally {
  await browser.close();
}
