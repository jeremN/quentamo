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
