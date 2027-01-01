import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import { base } from "../presets.js";
import { initialize } from "../engine.js";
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
// Independent depth check using ray/triangle intersections on the posed jacket.
function measure(body) {
  const mesh = body.group.getObjectByName("Outfit"),
    hair = body.group.getObjectByName("Hair");
  const idx = mesh.geometry.index.array;
  const spine = body.rig.spine02.bone,
    sk = body.skeleton;
  const inv = new T.Matrix4()
    .multiplyMatrices(
      spine.matrixWorld,
      sk.boneInverses[sk.bones.indexOf(spine)],
    )
    .invert();
  const v = Array.from(
    { length: mesh.geometry.attributes.position.count },
    (_, i) => mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(inv),
  );
  const tris = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = v[idx[i]],
      b = v[idx[i + 1]],
      c = v[idx[i + 2]];
    if (Math.min(a.z, b.z, c.z) > 0) continue;
    tris.push([
      a,
      b,
      c,
      Math.min(a.x, b.x, c.x),
      Math.max(a.x, b.x, c.x),
      Math.min(a.y, b.y, c.y),
      Math.max(a.y, b.y, c.y),
    ]);
  }
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, 0, 1)),
    hit = new T.Vector3();
  let count = 0,
    max = -1;
  for (let i = 0; i < hair.geometry.attributes.position.count; i += 7) {
    if (hair.geometry.morphAttributes.position[0].getX(i) < 0.003) continue;
    const p = hair.getVertexPosition(i, new T.Vector3()).applyMatrix4(inv);
    ray.origin.set(p.x, p.y, -1);
    let z = Infinity;
    for (const t of tris) {
      if (p.x < t[3] || p.x > t[4] || p.y < t[5] || p.y > t[6]) continue;
      if (ray.intersectTriangle(t[0], t[1], t[2], false, hit))
        z = Math.min(z, hit.z);
    }
    if (z < 0) {
      if (p.z > z) count++;
      max = Math.max(max, p.z - z);
    }
  }
  return [count, Math.round(max * 1000)];
}
for (const hair of ["braid01", "ponytail01"]) {
  const p = {
      ...base,
      mass: 75,
      frame: 35,
      muscle: 85,
      height: 155,
      hair,
      motion: "Walk",
      fibres: 0,
    },
    body = await build(p);
  for (const [nod, turn, tilt, twist] of [
    [5, 5, 0, 0],
    [-45, 65, 20, 25],
    [45, 65, 20, 25],
    [-50, 0, 0, 0],
    [50, 0, 0, 0],
    [0, -80, -30, -40],
  ]) {
    let total = 0,
      peak = -1000,
      raw = 0,
      before = -1000;
    for (let frame = 0; frame < 8; frame++) {
      body.pose({ ...p, nod, turn, tilt, twist, contact: 0 }, frame * 0.375);
      const [n, d] = measure(body);
      raw += n;
      before = Math.max(before, d);
      body.pose({ ...p, nod, turn, tilt, twist }, frame * 0.375);
      let [count, depth] = measure(body);
      total += count;
      peak = Math.max(peak, depth);
    }
    console.log(hair, nod, turn, raw, before, total, peak);
    assert(peak > -1000, "No sampled garment surface");
    assert.equal(total, 0, "Hair inside jacket");
    if (hair === "braid01") assert(raw > 0, "Baseline should intersect");
  }
  body.dispose();
}
