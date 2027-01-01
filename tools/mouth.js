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
let db = JSON.parse(gunzipSync(await readFile("public/mesh.gz")));
for (const preset of presets) {
  const settings = { ...preset, hair: "none", nod: 0, turn: 0, tilt: 0 };
  const m = await build(settings);
  const skin = m.group.getObjectByName("Skin"),
    teeth = m.group.getObjectByName("Teeth");
  const point = (id) =>
    skin.getVertexPosition(db.parts.skin.src.indexOf(id), new T.Vector3());
  const a = teeth.geometry.attributes;
  const lower = [];
  for (let i = 0; i < a.position.count; i++) {
    if (
      m.skeleton.bones[a.skinIndex.getX(i)].name === "jaw" &&
      Math.abs(a.position.getX(i)) < 0.007
    )
      lower.push(i);
  }
  assert(lower.length > 0);
  for (const name of ["Teeth", "Tongue"]) {
    const part = m.group.getObjectByName(name);
    assert(part.material.vertexColors);
    const colors = part.geometry.attributes.color.array;
    assert(colors.every((x) => x > 0 && x <= 1));
    assert(Math.max(...colors) > Math.min(...colors) * 3);
  }
  m.pose(settings, null);
  const rest = point(474),
    lip = point(523);
  assert(Math.abs(rest.y - lip.y) < 0.0006, preset.name + " seam");
  m.pose({ ...settings, upperLipRaise: 100 }, null);
  assert(point(474).y - rest.y > 0.004);
  assert(point(523).distanceTo(lip) < 0.0001);
  m.pose({ ...settings, lipPress: 100, upperLipRaise: 100 }, null);
  assert.equal(
    skin.morphTargetInfluences[skin.morphTargetDictionary.upperLipRaise],
    0,
  );
  let prev = -Infinity;
  for (let jawOpen = 0; jawOpen <= 100; jawOpen += 10) {
    m.pose({ ...settings, jawOpen }, null);
    const top = point(474),
      bottom = point(523),
      gap = top.y - bottom.y;
    assert(gap > prev && gap < 0.04, preset.name + " opening");
    prev = gap;
    const front = Math.max(
      ...lower.map((i) => teeth.getVertexPosition(i, new T.Vector3()).z),
    );
    assert(bottom.z - front > 0.004, preset.name + " incisor clearance");
    assert(m.mouthFocus().distanceTo(top.lerp(bottom, 0.5)) < 1e-6);
  }
  assert(prev > 0.027);
  console.log(preset.name, (prev * 1000).toFixed(1), "mm");
  m.dispose();
}
