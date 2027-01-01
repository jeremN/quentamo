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
const data = JSON.parse(gunzipSync(await readFile("public/mesh.gz"))).parts
  .skin;
function meter(m, joint, side) {
  const o = m.group.getObjectByName("Skin"),
    pos = o.geometry.attributes.position;
  const b = m.rig[joint + "." + side],
    center = b.origin;
  const radius =
    ((joint === "lowerarm01" ? 0.115 : 0.155) * m.rig["head"].origin.y) / 1.64;
  const ids = [];
  for (let i = 0; i < data.idx.length; i += 3) {
    const tri = data.idx.slice(i, i + 3);
    if (
      tri.every(
        (k) =>
          new T.Vector3().fromBufferAttribute(pos, k).distanceTo(center) <
          radius,
      )
    )
      ids.push(...tri);
  }
  const verts = new Map([...new Set(ids)].map((i) => [i, new T.Vector3()]));
  return () => {
    const origin = b.bone.getWorldPosition(new T.Vector3());
    for (const [k, v] of verts) o.getVertexPosition(k, v).sub(origin);
    let volume = 0;
    const cross = new T.Vector3();
    for (let i = 0; i < ids.length; i += 3)
      volume +=
        verts
          .get(ids[i])
          .dot(
            cross.crossVectors(verts.get(ids[i + 1]), verts.get(ids[i + 2])),
          ) / 6;
    return volume * 1e6;
  };
}
for (const p of presets) {
  const settings = {
    ...p,
    hair: "none",
    bend: 0,
    knee: 0,
    arms: 0,
    response: 0,
  };
  const m = await build(settings);

  for (const joint of ["lowerarm01", "lowerleg01"])
    for (const side of ["L", "R"]) {
      const volume = meter(m, joint, side);
      m.pose(settings);
      const rest = volume();
      assert(rest > 0);
      let worst = 0,
        raw;
      for (const bend of [0, 11, 25, 39, 50, 67, 75, 93, 100]) {
        const measure = (jointVolume) => {
          m.pose({ ...settings, bend, knee: bend, jointVolume });
          return volume() / rest;
        };
        raw = measure(0);
        const half = measure(50),
          corrected = measure(100);
        if (!bend) assert.equal(raw, corrected);
        assert(half >= raw - 1e-5 && half <= corrected + 1e-5);
        worst = Math.max(worst, Math.abs(corrected - 1));
      }
      if (joint === "lowerarm01") {
        const wrist = m.rig["wrist." + side].bone;
        const shoulder = m.rig["upperarm01." + side].bone;
        let previous = Infinity;
        for (let i = 0; i <= 10; i++) {
          m.pose({ ...settings, motion: "Curl", arms: 32 }, i / 5);
          const distance = wrist
            .getWorldPosition(new T.Vector3())
            .distanceTo(shoulder.getWorldPosition(new T.Vector3()));
          assert(distance < previous);
          previous = distance;
          worst = Math.max(worst, Math.abs(volume() / rest - 1));
        }
      }
      console.log(p.name, joint, side, raw.toFixed(4), worst.toFixed(4));
      assert(raw < 0.97 && worst < 0.01);
    }
  m.dispose();
}
