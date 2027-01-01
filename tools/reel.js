// Render a 12 s GLB exported with "All motions" to a sequence for ffmpeg.
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
const source = path.resolve(process.argv[2] || "/tmp/Showcase.glb");
const dir = process.argv[3] || "/tmp/frames";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const modules = new Map([
    ["/three.js", "build/three.module.js"],
    ["/three.core.js", "build/three.core.js"],
    ["/loaders/GLTFLoader.js", "examples/jsm/loaders/GLTFLoader.js"],
    [
      "/utils/BufferGeometryUtils.js",
      "examples/jsm/utils/BufferGeometryUtils.js",
    ],
  ]);
  await page.route("http://localhost/**", (route) => {
    const url = new URL(route.request().url()).pathname;
    if (url === "/model.glb") return route.fulfill({ path: source });
    if (modules.has(url))
      return route.fulfill({
        path: path.resolve("node_modules/three", modules.get(url)),
        contentType: "text/javascript",
      });
    return route.fulfill({
      contentType: "text/html",
      body: '<script type="importmap">{"imports":{"three":"/three.js"}}</script>',
    });
  });
  await page.goto("http://localhost/");
  await page.evaluate(async () => {
    const T = await import("three");
    const { GLTFLoader } = await import("/loaders/GLTFLoader.js");
    const { scene, animations } = await new GLTFLoader().loadAsync(
      "/model.glb",
    );
    const mixer = new T.AnimationMixer(scene);
    if (animations[0].duration !== 12)
      throw new Error("Expected the 12 second sequence");
    mixer.clipAction(animations[0]).play();
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(480, 600);
    const camera = new T.PerspectiveCamera(29, 0.8, 0.01, 20);
    scene.add(new T.HemisphereLight("#fff8ef", "#b3adcb", 1.25));
    for (const [x, y, z, c, intensity] of [
      [-4, 4, 4, "#ffe8d0", 2.4],
      [4, 2, 1, "#bccfff", 1.15],
      [2, 2, -3, "#ffefe1", 3.3],
    ]) {
      const light = new T.DirectionalLight(c, intensity);
      light.position.set(x, y, z);
      scene.add(light);
    }
    const out = document.createElement("canvas");
    out.width = 480;
    out.height = 600;
    const ctx = out.getContext("2d");
    const bg = ctx.createRadialGradient(220, 227, 10, 240, 290, 445);
    bg.addColorStop(0, "#777c8c");
    bg.addColorStop(1, "#212536");
    window.renderFrame = (t) => {
      mixer.setTime(t);
      const focus = t < 4 ? 1.64 : t < 8 ? 1.02 : 0.91;
      const dist = t < 4 ? 0.98 : t < 8 ? 4.7 : 4.08,
        theta =
          t < 4
            ? 0.52 - t * 0.17
            : t < 8
              ? -0.2 + (t - 4) * 0.1
              : 0.4 + (t - 8) * 0.235;
      camera.position.set(
        dist * Math.sin(theta),
        focus + 0.03,
        dist * Math.cos(theta),
      );
      camera.lookAt(0, focus, t < 4 ? 0.05 : 0);
      renderer.render(scene, camera);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 480, 600);
      ctx.drawImage(renderer.domElement, 0, 0);
      return out.toDataURL("image/jpeg", 0.95).split(",")[1];
    };
  });
  for (let i = 0; i < 216; i++) {
    const frame = await page.evaluate((t) => window.renderFrame(t), i / 18);
    await writeFile(
      path.join(dir, String(i).padStart(3, "0") + ".jpg"),
      Buffer.from(frame, "base64"),
    );
  }
} finally {
  await browser.close();
}
