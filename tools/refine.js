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
const { src } = JSON.parse(gunzipSync(await readFile("public/mesh.gz"))).parts
  .skin;
const V = T.Vector3;
for (const preset of presets) {
  const p = { ...preset, skinMesh: "fine", hair: "none" };
  const m = await build(p);
  const skin = m.group.getObjectByName("Skin"),
    g = skin.geometry;
  const { position, normal, skinIndex, skinWeight, uv } = g.attributes;
  const idx = g.index.array;
  const point = (i) => new V().fromBufferAttribute(position, i);
  const norm = (a, b, c) =>
    point(b)
      .sub(point(a))
      .cross(point(c).sub(point(a)));
  let flipped = 0,
    seams = 0,
    maxGap = 0,
    rounded = 0;
  const edges = new Map(),
    cuts = [];
  for (let i = 0; i < idx.length; i += 12) {
    const a = idx[i],
      b = idx[i + 4],
      c = idx[i + 8],
      n = norm(a, b, c);
    for (let j = i; j < i + 12; j += 3)
      if (norm(idx[j], idx[j + 1], idx[j + 2]).dot(n) < 0) flipped++;
    for (const [x, y, z] of [
      [a, b, idx[i + 1]],
      [a, c, idx[i + 2]],
      [b, c, idx[i + 5]],
    ]) {
      assert(x < src.length && y < src.length && z >= src.length);
      const d = point(x).lerp(point(y), 0.5).distanceTo(point(z));
      assert(d <= 0.002001);
      if (d > 0.0001) rounded++;
      assert(Math.abs(uv.getX(z) - (uv.getX(x) + uv.getX(y)) * 0.5) < 1e-6);
      const key = [src[x], src[y]].sort().join("/");
      if (edges.has(key) && edges.get(key) !== z) {
        seams++;
        cuts.push([z, edges.get(key)]);
        maxGap = Math.max(maxGap, point(z).distanceTo(point(edges.get(key))));
      }
      edges.set(key, z);
    }
  }
  console.log(p.name, position.count, idx.length / 3, {
    flipped,
    seams,
    maxGap,
    rounded,
  });
  assert.equal(flipped, 0);
  assert(seams > 0 && maxGap < 1e-7 && rounded > 0);
  const a = new V(),
    b = new V();
  for (const motion of ["Curl", "Wave"]) {
    m.pose({ ...p, motion, smile: 55, jawOpen: 36, blinkLeft: 67 }, 2);
    let gap = 0;
    for (const [x, y] of cuts) {
      skin.getVertexPosition(x, a);
      skin.getVertexPosition(y, b);
      gap = Math.max(gap, a.distanceTo(b));
    }
    console.log(motion, "gap", gap);
    assert(gap < 1e-6);
  }
  for (let i = 0; i < position.count; i++) {
    let total = 0;
    for (let k = 0; k < 4; k++) {
      total += skinWeight.getComponent(i, k);
      assert(skinIndex.getComponent(i, k) < skin.skeleton.bones.length);
    }
    assert(Math.abs(total - 1) < 1e-5);
    assert(
      Math.abs(new V().fromBufferAttribute(normal, i).length() - 1) < 1e-4,
    );
  }
  for (const fields of Object.values(g.morphAttributes))
    for (const field of fields)
      assert(
        field.count === position.count && field.array.every(Number.isFinite),
      );
  for (const name of [
    "smile",
    "blinkLeft",
    "KnucklesR",
    ...(p.outfit === "male_casualsuit06" ? ["BicepsL"] : []),
  ]) {
    const target = g.morphAttributes.normal[skin.morphTargetDictionary[name]];
    assert(
      target.name === name && target.array.some((x) => Math.abs(x) > 0.01),
      name,
    );
  }
  m.dispose();
}
