import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import { presets } from "../presets.js";
import { initialize } from "../engine.js";
import { measurements, bodyAnatomy, facialAnatomy } from "../anatomy.js";
// Exercise the real WASM and geometry code without decoding images or opening a GPU.
globalThis.fetch = async (f) =>
  new Response(await readFile("public/" + f), {
    headers: {
      "Content-Type": f.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream",
    },
  });
T.TextureLoader.prototype.loadAsync = async () => new T.Texture();
const build = await initialize();
const landmarks = [facialAnatomy, ...bodyAnatomy].flatMap((a) => a.slice(1));
for (const preset of presets) {
  for (const height of [150, preset.height, 205]) {
    const settings = { ...preset, height, motion: "Walk" };
    const body = await build(settings);
    const skin = body.group.getObjectByName("Skin").geometry;
    skin.computeBoundingBox();
    assert(
      Math.abs(
        new T.Box3().setFromBufferAttribute(skin.attributes.position).max.y -
          height / 100,
      ) < 1e-5,
    );
    for (const obj of body.group.children.filter((o) => o.isMesh)) {
      for (const a of Object.values(obj.geometry.attributes))
        assert(a.array.every(Number.isFinite), obj.name);
    }
    const feet = ["foot.R", "foot.L"].map((k) => body.rig[k]);
    for (let i = 0; i < 60; i++) {
      body.pose(settings, i / 60);
      const h = feet.map(
        (f) => f.bone.getWorldPosition(new T.Vector3()).y - f.origin.y,
      );
      assert(Math.abs(Math.min(...h)) < 0.001, JSON.stringify({ height, h }));
    }
    const stats = measurements(body.rig);
    console.log(preset.name, height, Object.values(stats).join(" / "));
    body.dispose();
  }
}
for (const [k, , lo, hi] of landmarks) {
  const a = await build({ ...presets[0], [k]: lo }),
    b = await build({ ...presets[0], [k]: hi });
  const skin = (x) =>
    x.group.getObjectByName("Skin").geometry.attributes.position.array;
  const other = skin(b);
  assert(
    skin(a).some((v, i) => Math.abs(v - other[i]) > 0.0001),
    k,
  );
  a.dispose();
  b.dispose();
}
console.log(landmarks.length, "anatomy controls verified");
