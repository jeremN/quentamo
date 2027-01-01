import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import { presets } from "../presets.js";
import { initialize } from "../engine.js";
import { measurements, bodyAnatomy, facialAnatomy } from "../anatomy.js";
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
const landmarks = [facialAnatomy, ...bodyAnatomy].flatMap((a) => a.slice(1));
for (const preset of presets) {
  for (const height of [150, preset.height, 205]) {
    const settings = { ...preset, height, motion: "Walk" };
    const body = await build(settings);
    const skin = body.group.getObjectByName("Skin").geometry;
    skin.computeBoundingBox();
    assert(
      Math.abs(
        new T.Box3().setFromBufferAttribute(skin.attributes.position).max.y -
          height / 100,
      ) < 1e-5,
    );
    for (const obj of body.group.children.filter((o) => o.isMesh)) {
      for (const a of Object.values(obj.geometry.attributes))
        assert(a.array.every(Number.isFinite), obj.name);
    }
    const feet = ["foot.R", "foot.L"].map((k) => body.rig[k]);
    for (let i = 0; i < 60; i++) {
      body.pose(settings, i / 60);
      const h = feet.map(
        (f) => f.bone.getWorldPosition(new T.Vector3()).y - f.origin.y,
      );
      assert(Math.abs(Math.min(...h)) < 0.001, JSON.stringify({ height, h }));
    }
    const stats = measurements(body.rig);
    console.log(preset.name, height, Object.values(stats).join(" / "));
    body.dispose();
  }
}
for (const [k, , lo, hi] of landmarks) {
  const a = await build({ ...presets[0], [k]: lo }),
    b = await build({ ...presets[0], [k]: hi });
  const skin = (x) =>
    x.group.getObjectByName("Skin").geometry.attributes.position.array;
  const other = skin(b);
  assert(
    skin(a).some((v, i) => Math.abs(v - other[i]) > 0.0001),
    k,
  );
  a.dispose();
  b.dispose();
}
console.log(landmarks.length, "anatomy controls verified");
const flexed = await build({ ...presets[0], motion: "Wave" });
for (const name of ["Skin", "Outfit"]) {
  const mesh = flexed.group.getObjectByName(name);
  const get = (k) => mesh.morphTargetInfluences[mesh.morphTargetDictionary[k]];
  const state = { ...presets[0], effort: 0, response: 100 };
  flexed.pose({ ...state, bend: 0 });
  const resting = get("BicepsR");
  flexed.pose({ ...state, bend: 100 });
  assert(get("BicepsR") > resting + 0.4);
  for (const k of [
    "Biceps",
    "Triceps",
    "Forearm",
    "Quads",
    "Hamstrings",
    "Calf",
  ]) {
    for (const side of ["L", "R"]) {
      const attr =
        mesh.geometry.morphAttributes.position[
          mesh.morphTargetDictionary[k + side]
        ];
      assert(
        attr.array.every(Number.isFinite) &&
          attr.array.some((x) => Math.abs(x) > 0.0005),
        name + k + side,
      );
    }
  }
  const curl = { ...state, motion: "Curl", bend: 0, grip: 0 };
  flexed.pose(curl, 0);
  const initial = mesh.morphTargetInfluences.slice();
  flexed.pose(curl, 2);
  for (const key of ["Biceps", "Forearm", "Elbow"])
    for (const side of ["L", "R"])
      assert(
        get(key + side) >
          initial[mesh.morphTargetDictionary[key + side]] +
            (key === "Elbow" ? 0.2 : 0.4),
        name + key + side + " " + get(key + side),
      );
  flexed.pose(curl, 4);
  assert.deepEqual(initial, mesh.morphTargetInfluences);
  const walk = { ...state, motion: "Walk" };
  flexed.pose(walk, 0.365);
  const weights = mesh.morphTargetInfluences.slice();
  flexed.pose(walk, 2.4);
  flexed.pose(walk, 0.365);
  assert.deepEqual(weights, mesh.morphTargetInfluences);
  flexed.pose({ ...walk, response: 0 }, 0.365);
  assert.equal(get("QuadsR"), 0);
}
console.log("Bilateral muscle activation, seeking and bypass verified");
const actor = flexed.group.getObjectByName("Skin");
const weight = (k) =>
  actor.morphTargetInfluences[actor.morphTargetDictionary[k]];
const portrait = {
  ...presets[0],
  motion: "Idle",
  lidFollow: 100,
  wide: 0,
  blinkLeft: 0,
  blinkRight: 0,
};
flexed.pose({ ...portrait, gazeY: 100 });
assert(Math.abs(weight("wide") - 0.42) < 1e-6);
flexed.pose({ ...portrait, gazeY: -100 });
assert(Math.abs(weight("blinkLeft") - 0.24) < 1e-6);
flexed.pose({ ...portrait, gazeY: 100 }, 1.42);
assert.equal(weight("wide"), 0);
assert.equal(weight("blinkRight"), 1);
flexed.pose(portrait, 1.36);
const closing = weight("blinkLeft");
flexed.pose(portrait, 1.48);
assert(weight("blinkLeft") > closing);
console.log("Lid follow and asymmetric blink timing passed");
for (const k of [
  "cornerL",
  "cornerR",
  "browsOuterL",
  "browsOuterR",
  "cheekRaise",
  "crowFeet",
  "foreheadFold",
]) {
  const a =
    actor.geometry.morphAttributes.position[actor.morphTargetDictionary[k]];
  assert(
    a.array.every(Number.isFinite) &&
      a.array.some((x) => Math.abs(x) > 0.00001),
    k,
  );
}
flexed.pose({
  ...portrait,
  age: 66,
  folds: 100,
  smile: 0,
  cornerL: 85,
  cornerR: 0,
  browsUp: 60,
  squint: 75,
});
assert(weight("cornerL") > 0.8 && weight("cornerR") === 0);
assert(weight("foreheadFold") > 0.5 && weight("crowFeet") > 0.6);
flexed.pose({ ...portrait, folds: 0, squint: 100, browsUp: 100 });
assert.equal(weight("foreheadFold"), 0);
assert.equal(weight("crowFeet"), 0);
console.log("Facial action controls and fold bypass passed");
const still = await build({ ...presets[0], glide: 0 });
for (const label of ["Skin", "Outfit"]) {
  const target = (m) => {
    const a = m.group.getObjectByName(label);
    return a.geometry.morphAttributes.position[a.morphTargetDictionary.BicepsL];
  };
  const a = target(flexed),
    b = target(still),
    n = flexed.group.getObjectByName(label).geometry.attributes.normal;
  let max = 0;
  for (let i = 0; i < a.count; i++) {
    const delta = new T.Vector3()
      .fromBufferAttribute(a, i)
      .sub(new T.Vector3().fromBufferAttribute(b, i));
    max = Math.max(max, delta.length());
    assert(
      Math.abs(delta.dot(new T.Vector3().fromBufferAttribute(n, i))) < 1e-7,
    );
  }
  assert(max > 0.00005 && max < 0.01);
  console.log(label, "peak tangential displacement (mm)", max * 1000);
}
still.dispose();
