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

import { palmFrame } from "../hands.js";
const V = T.Vector3;
for (const [i, preset] of presets.entries()) {
  const p = {
    ...preset,
    hands: [0, -55, 55, -25, 25][i],
    arms: 0,
    bend: 0,
    hair: "none",
  };
  const m = await build(p);
  for (const side of ["L", "R"]) {
    const { origin, forward, inward, length, across } = palmFrame(m.rig, side);
    const path = (i) => {
      const a = [];
      for (let j = 1; j <= 3; j++) {
        const b = m.rig["finger" + i + "-" + j + "." + side].bone;
        for (let k = 0; k <= 8; k++)
          a.push(
            b
              .localToWorld(new V(0, (b.userData.length * k) / 8, 0))
              .sub(origin)
              .divideScalar(length),
          );
      }
      return a;
    };
    let min = Infinity,
      previous = Infinity;
    for (let grip = 0; grip <= 100; grip += 2) {
      m.pose({ ...p, grip });
      const thumb = path(1),
        fingers = [2, 3, 4, 5].map(path);
      for (const point of thumb)
        for (const finger of fingers)
          for (const v of finger) min = Math.min(min, point.distanceTo(v));
      const reach = fingers.reduce(
        (n, f) => n + f.at(-1).distanceTo(forward.clone().multiplyScalar(0.55)),
        0,
      );
      assert(reach < previous, p.name + " " + side + " " + grip);
      previous = reach;
      if (grip === 100) {
        for (const finger of fingers) {
          const tip = finger.at(-1);
          assert(tip.dot(inward) > 0.08 && tip.dot(inward) < 0.35);
          assert(tip.dot(forward) < 0.75);
        }
        assert(thumb.at(-1).dot(across) < 0.18);
      }
    }
    console.log(
      p.name,
      side,
      "Minimum thumb axis distance / palm length",
      min.toFixed(3),
    );
    assert(min > 0.115);
    m.pose({ ...p, spread: 0 });
    const span = () => path(2).at(-1).distanceTo(path(5).at(-1));
    const narrow = span();
    m.pose({ ...p, spread: 100 });
    assert(span() > narrow);
    const skin = m.group.getObjectByName("Skin"),
      outfit = m.group.getObjectByName("Outfit");
    const weight = (mesh, key) =>
      mesh.morphTargetInfluences[mesh.morphTargetDictionary[key + side]];
    const position = (name) =>
      m.rig[name + "." + side].bone.getWorldPosition(new V());
    const lifted = (shoulderLift) => {
      m.pose({ ...p, grip: 100, arms: -55, shoulderLift });
      const start = position("upperarm01");
      return {
        start,
        direction: position("lowerarm01").sub(start).normalize(),
      };
    };
    const locked = lifted(0),
      free = lifted(100);
    assert(free.start.y > locked.start.y + 0.004);
    assert(free.direction.distanceTo(locked.direction) < 1e-6);
    assert(weight(skin, "Knuckles") > 0.7);
    assert(weight(skin, "Deltoid") > 0.2);
    assert.equal(weight(skin, "Deltoid"), weight(outfit, "Deltoid"));
    for (const [mesh, key] of [
      [skin, "Knuckles"],
      [skin, "Deltoid"],
      [outfit, "Deltoid"],
    ]) {
      const target =
        mesh.geometry.morphAttributes.position[
          mesh.morphTargetDictionary[key + side]
        ];
      assert(
        target.array.every(Number.isFinite) &&
          target.array.some((x) => Math.abs(x) > 0.0005),
        p.name + key + side + mesh.name,
      );
    }
    m.pose({ ...p, grip: 100, knuckles: 0, response: 0 });
    assert.equal(weight(skin, "Knuckles"), 0);
    assert.equal(weight(skin, "Deltoid"), 0);
  }
  m.dispose();
}
