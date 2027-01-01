import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import { base, presets } from "../presets.js";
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
for (const hair of [
  "short04",
  "short02",
  "afro01",
  "bob01",
  "ponytail01",
  "braid01",
  "none",
]) {
  const body = await build({ ...base, hair });
  const strands = body.group.getObjectByName("Fibres");
  if (hair === "none") assert(!strands);
  else {
    const g = strands.geometry;
    const guides = strands.userData.guides;
    console.log(hair, guides, strands.userData.hairline);
    const roots = strands.userData.hairline;
    if (hair === "short04") {
      assert(roots > 100);
      const start = (guides - roots) * 18;
      const head = body.skeleton.bones.indexOf(body.rig.head.bone);
      for (let i = start; i < guides * 18; i++) {
        assert.equal(g.attributes.skinIndex.getX(i), head);
        assert.equal(g.attributes.skinWeight.getX(i), 1);
      }
      const plain = await build({ ...base, hair, hairline: 0 });
      const original = plain.group.getObjectByName("Fibres");
      assert.equal(original.userData.hairline, 0);
      assert.deepEqual(
        original.geometry.attributes.position.array,
        g.attributes.position.array.subarray(0, start * 3),
      );
      plain.dispose();
    } else assert.equal(roots, 0);
    assert(guides > 100);
    assert(strands.material.anisotropy > 0);
    const { tangent, normal } = g.attributes;
    for (let i = 0; i < tangent.count; i += 2) {
      const t = new T.Vector3().fromBufferAttribute(tangent, i);
      assert(Math.abs(t.length() - 1) < 1e-5);
      assert(
        Math.abs(t.dot(new T.Vector3().fromBufferAttribute(normal, i))) < 1e-4,
      );
      assert.equal(tangent.getW(i), 1);
    }
    assert.equal(g.attributes.position.count, 18 * guides);
    assert.equal(g.index.count, 48 * guides);
    assert(g.attributes.position.array.every(Number.isFinite));
  }
  body.dispose();
}
const subject = await build(base);
const triangles = (name) =>
  subject.group.getObjectByName(name).geometry.index.count / 3;
console.log("Eye layers", triangles("Eyes"), triangles("Cornea"));
assert.equal(triangles("Eyes"), 1060);
assert.equal(triangles("Cornea"), 980);
for (const hair of ["ponytail01", "braid01"]) {
  const p = { ...base, hair, motion: "Walk", sway: 100 };
  const model = await build(p);
  const [cap, fibres] = ["Hair", "Fibres"].map((k) =>
    model.group.getObjectByName(k),
  );
  for (const m of [cap, fibres]) {
    const a = m.geometry.morphAttributes.position[0];
    assert(a.array.every(Number.isFinite));
    assert(
      a.array.some((x) => x > 0.001),
      hair + m.name,
    );
  }
  const strip = fibres.geometry.attributes.position;
  for (let i = 0; i < strip.count; i += 2) {
    const l = new T.Vector3().fromBufferAttribute(strip, i);
    const r = new T.Vector3().fromBufferAttribute(strip, i + 1);
    assert(l.distanceTo(r) < 0.003, "Ribbon width " + hair);
    for (const delta of fibres.geometry.morphAttributes.position)
      assert.equal(delta.getZ(i), delta.getZ(i + 1));
  }
  model.pose(p, 0.25);
  const weights = cap.morphTargetInfluences.slice();
  assert(weights.some((x) => x > 0.01));
  assert.deepEqual(weights, fibres.morphTargetInfluences);
  model.pose({ ...p, sway: 0 }, 1);
  assert(cap.morphTargetInfluences.slice(0, 3).every((x) => x === 0));
  model.pose(p, 4.25);
  assert.deepEqual(weights, cap.morphTargetInfluences);
  console.log(hair, "swing loop, attachment and bypass passed");
  model.dispose();
}
for (const name of ["Brows", "Lashes"]) {
  const mat = subject.group.getObjectByName(name).material;
  assert(mat.transparent && !mat.depthWrite && mat.alphaTest < 0.02);
}

// Forehead roots begin above eye level. Test side guides below that line on
// both temples, using each character's own interocular distance as the scale.
for (const preset of presets) {
  const model = await build({
    ...preset,
    hair: "short04",
    hairline: 64,
    fibres: 65,
  });
  const fibres = model.group.getObjectByName("Fibres");
  const { guides, hairline } = fibres.userData;
  const eye = model.rig["eye.L"].origin;
  const pos = fibres.geometry.attributes.position;
  const sides = [0, 0];
  for (let i = (guides - hairline) * 18; i < pos.count; i += 18) {
    const point = new T.Vector3().fromBufferAttribute(pos, i);
    if (point.y > eye.y + 0.3 * eye.x) continue;
    assert(Math.abs(point.x) > 1.3 * eye.x);
    sides[point.x > 0 ? 1 : 0]++;
    for (let j = 2; j < 18; j += 2) {
      const next = new T.Vector3().fromBufferAttribute(pos, i + j);
      assert(next.distanceTo(point) < 0.0044);
      point.copy(next);
    }
  }
  console.log(preset.name, "sideburn guides", sides);
  assert(sides.every((n) => n > 10));
  model.dispose();
}
