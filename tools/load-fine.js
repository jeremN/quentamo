import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { AnimationMixer, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Decode mesh and animation on CPU. The Blender test verifies packed images.
const loader = new GLTFLoader();
loader.register(() => ({
  name: "skipImages",
  loadTexture: async () => new Texture(),
}));
const bytes = await readFile(process.argv[2]);
const { scene, animations } = await loader.parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
let skin;
scene.traverse((o) => {
  if (o.isSkinnedMesh && o.material.name === "Skin") skin = o;
});
const { position, normal } = skin.geometry.morphAttributes;
assert(position.length === 42 && normal.length === position.length);
const mixer = new AnimationMixer(scene);
mixer.clipAction(animations[0]).play();
const name = "KnucklesL",
  id = skin.morphTargetDictionary[name];
function sample(t) {
  mixer.setTime(t);
  scene.updateMatrixWorld(true);
  return skin.morphTargetInfluences[id];
}
const initial = sample(0);
assert(sample(2) > initial + 0.5);
const v = new Vector3();
for (let i = 0; i < position[id].count; i += 13) {
  skin.getVertexPosition(i, v);
  assert(Number.isFinite(v.length()));
}
assert(normal[id].array.some((v) => Math.abs(v) > 0.01));
assert(Math.abs(sample(4) - initial) < 1e-6);
console.log(
  "Three.js reloaded the Cinema loop",
  position.length,
  "normal targets",
);
