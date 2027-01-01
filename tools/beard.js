import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import { presets } from "../presets.js";
import { initialize } from "../engine.js";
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
import { gunzipSync } from "node:zlib";
import { follicles } from "../beard.js";
const db = JSON.parse(gunzipSync(await readFile("public/mesh.gz")));
const rest = gunzipSync(await readFile("public/shapes.gz"));
const roots = follicles(
  new Float32Array(rest.buffer, rest.byteOffset, db.count * 3),
  db.parts.skin,
).filter((r) => r.threshold < 1);
console.log(roots.length, roots.filter((r) => r.moustache).length);
for (const preset of presets) {
  const settings = {
    ...preset,
    hair: "none",
    beard: 100,
    moustache: 100,
    beardLength: 57,
  };
  const m = await build(settings);
  const skin = m.group.getObjectByName("Skin"),
    beard = m.group.getObjectByName("Beard");
  assert(beard.material.anisotropy > 0);
  assert(beard.skeleton === skin.skeleton);
  assert(beard.geometry.attributes.position.array.every(Number.isFinite));
  const point = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3();
  assert.equal(roots.length, beard.userData.guides);
  for (const jawOpen of [0, 45, 100]) {
    m.pose({ ...settings, jawOpen, smile: jawOpen * 0.6 }, null);
    const errors = [];
    for (let i = 0; i < roots.length; i++) {
      const r = roots[i];
      point.setScalar(0);
      r.ids.forEach((v, j) =>
        point.addScaledVector(skin.getVertexPosition(v, a), r.w[j]),
      );
      beard.getVertexPosition(i * 6, a);
      beard.getVertexPosition(i * 6 + 1, b);
      errors.push(a.lerp(b, 0.5).distanceTo(point) * 1000);
    }
    errors.sort((a, b) => a - b);
    assert(errors.at(-1) < 0.45);
    assert(errors[Math.floor(errors.length * 0.95)] < 0.2);
    console.log(
      preset.name,
      jawOpen,
      errors[Math.floor(errors.length * 0.95)],
      errors.at(-1),
    );
  }
  m.dispose();
}
for (const [beard, moustache] of [
  [0, 0],
  [100, 0],
  [0, 100],
]) {
  const m = await build({ ...presets[0], hair: "none", beard, moustache });
  const obj = m.group.getObjectByName("Beard");
  const count = roots.filter((r) => (r.moustache ? moustache : beard)).length;
  if (count) assert.equal(obj.userData.guides, count);
  else assert(!obj);
  m.dispose();
}
