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
for (const preset of presets) {
  const settings = { ...preset, hair: "none" };
  const rest = await build(settings);
  for (const sign of [-1, 1]) {
    const sculpt = await build({
      ...settings,
      upperArch: 100 * sign,
      lowerArc: 100 * sign,
      lidPeak: 100 * sign,
    });
    for (const name of ["Skin", "Lashes", "Eyes", "Cornea"]) {
      const [a, b] = [rest, sculpt].map(
        (m) => m.group.getObjectByName(name).geometry,
      );
      const v = a.attributes.position.array,
        w = b.attributes.position.array;
      if (name === "Eyes" || name === "Cornea") {
        assert.deepEqual(v, w);
        continue;
      }
      const blink = (g) =>
        g.morphAttributes.position
          .filter((k) => k.name.startsWith("blink"))
          .map((k) => k.array);
      const [l, r] = blink(a),
        [u, d] = blink(b);
      let count = 0;
      for (let i = 0; i < v.length; i++) {
        assert(Number.isFinite(w[i]));
        if (v[i] === w[i]) continue;
        count++;
        const left = v[i - (i % 3)] > 0;
        assert(
          Math.abs(v[i] + (left ? l : r)[i] - w[i] - (left ? u : d)[i]) < 4e-7,
          name + " blink",
        );
        assert.equal((left ? r : l)[i], (left ? d : u)[i]);
      }
      assert(count > 10, name + " follows sculpt");
    }
    sculpt.dispose();
  }
  rest.dispose();
  console.log(preset.name, "OK");
}
