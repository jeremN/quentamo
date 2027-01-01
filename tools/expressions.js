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
    surfaceQuality: "portrait",
    age: 65,
    folds: 100,
  };
  const m = await build(p);
  const skin = m.group.getObjectByName("Skin");
  const { material, geometry, morphTargetDictionary: dict } = skin;
  assert.equal(material.normalMap.colorSpace, T.NoColorSpace);
  assert.equal(material.roughnessMap.colorSpace, T.NoColorSpace);
  const shader = {
    uniforms: {},
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader);
  assert(shader.fragmentShader.includes("mapN.xy +="));
  const weights = shader.uniforms.foldWeights.value;
  assert.equal(
    shader.uniforms.expressionHeight.value.colorSpace,
    T.NoColorSpace,
  );
  m.pose(p);
  assert.equal(weights.length(), 0);
  for (const [side, index, sign] of [
    ["L", 2, 1],
    ["R", 3, -1],
  ]) {
    m.pose({ ...p, ["corner" + side]: 90 });
    assert(weights.getComponent(index) > 0.85);
    assert.equal(weights.getComponent(5 - index), 0);
    const fold = geometry.morphAttributes.position[dict["smileFold" + side]];
    let peak = 0;
    for (let i = 0; i < fold.count; i++) {
      if (sign * geometry.attributes.position.getX(i) < 0)
        assert.equal(fold.getZ(i), 0);
      peak = Math.max(peak, Math.abs(fold.getZ(i)));
    }
    assert(peak > 0.00015 && peak < 0.002);
  }
  const action = { ...p, smile: 52, browsUp: 75, squint: 70 };
  m.pose(action);
  assert(weights.toArray().every((v) => v > 0.5 && v <= 1));
  m.pose({ ...action, folds: 0 });
  assert.equal(weights.length(), 0);
  console.log(p.name, "independent sides, expression and bypass OK");
  m.dispose();
}
await setupWrinkles();
const gpu = await build(presets[0]);
assert(gpu.group.getObjectByName("Skin").material.normalNode.isNode);
gpu.dispose();
