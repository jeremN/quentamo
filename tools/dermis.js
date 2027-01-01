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
import { setupWrinkles } from "../wrinkles.js";
for (const preset of presets) {
  const p = {
    ...preset,
    hair: "none",
    diffusion: 60,
    translucency: 100,
    perfusion: 40,
  };
  const m = await build(p);
  const skin = m.group.getObjectByName("Skin");
  const d = skin.geometry.attributes.dermis,
    pos = skin.geometry.attributes.position;
  const values = Array.from({ length: d.count }, (_, i) => d.getY(i)).filter(
    (x) => x > 0,
  );
  assert(values.length > 200 && Math.max(...values) > 0.15);
  assert(d.array.every((x) => Number.isFinite(x) && x >= 0 && x <= 1));
  const digits = new Set();
  for (let i = 0; i < d.count; i++) {
    if (pos.getY(i) < m.rig.head.origin.y - 0.08 && d.getY(i) > 0) {
      let finger = false;
      for (let k = 0; k < 4; k++) {
        const bone =
          skin.skeleton.bones[
            skin.geometry.attributes.skinIndex.getComponent(i, k)
          ];
        if (
          !bone.name.startsWith("finger") ||
          skin.geometry.attributes.skinWeight.getComponent(i, k) < 0.01
        )
          continue;
        finger = true;
        if (d.getY(i) > 0.03)
          digits.add(bone.name.split("-")[0] + bone.name.at(-1));
      }
      assert(finger);
    }
    if (Math.abs(pos.getX(i)) < 0.04) assert.equal(d.getY(i), 0);
  }
  assert.equal(digits.size, 10);
  const off = await build({
    ...p,
    diffusion: 0,
    perfusion: 0,
    translucency: 0,
  });
  const plain = off.group.getObjectByName("Skin").geometry.attributes;
  assert(plain.dermis.array.every((x) => x === 0));
  assert.deepEqual(plain.position.array, pos.array);
  assert.notDeepEqual(plain.color.array, skin.geometry.attributes.color.array);
  off.dispose();
  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.standard.vertexShader,
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  };
  skin.material.onBeforeCompile(shader);
  const key = new T.DirectionalLight(),
    rim = new T.DirectionalLight(0xff0000, 2);
  rim.position.set(0, 0, -1);
  const camera = new T.PerspectiveCamera();
  m.setLighting(key, rim, camera);
  assert.deepEqual(shader.uniforms.rimRGB.value.toArray(), [2, 0, 0]);
  assert.equal(shader.uniforms.rimDir.value.z, -1);
  camera.rotation.y = Math.PI;
  rim.visible = false;
  m.setLighting(key, rim, camera);
  assert.equal(shader.uniforms.rimRGB.value.length(), 0);
  assert.equal(shader.uniforms.rimDir.value.z, 1);
  console.log(p.name, values.length, Math.max(...values));
  m.dispose();
}
await setupWrinkles();
const gpu = await build(presets[0]);
assert(gpu.group.getObjectByName("Skin").material.emissiveNode.isNode);
gpu.dispose();
