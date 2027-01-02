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
import { fringe } from "../hairline.js";
for (const preset of presets) {
  const p = {
    ...preset,
    hair: "short04",
    hairline: 85,
    fibres: 80,
    hairSoftness: 80,
  };
  const m = await build(p);
  const skin = m.group.getObjectByName("Skin"),
    hair = m.group.getObjectByName("Hair");
  const sample = (overrides) =>
    fringe(skin, hair, m.rig, { ...p, ...overrides });
  const full = sample({}),
    sparse = sample({ hairline: 32 }),
    hard = sample({ hairSoftness: 0 });
  assert(!hard.some((path) => path.fine));
  const fine = full.filter((path) => path.fine);
  assert(fine.length > full.length * 0.2 && fine.length < full.length * 0.5);
  assert(full.length > sparse.length * 2);
  const key = (path) => path[0].toArray().join("/");
  const catalog = new Map(full.map((path) => [key(path), path]));
  for (const path of sparse) assert.deepEqual(path, catalog.get(key(path)));
  const mean = (paths) =>
    paths.reduce((sum, path) => sum + path.radius, 0) / paths.length;
  assert(mean(fine) < 0.8 * mean(full.filter((path) => !path.fine)));
  const a = skin.geometry.attributes.position,
    idx = skin.geometry.index.array;
  const vertices = Array.from({ length: a.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(a, i),
  );
  const triangles = [];
  for (let i = 0; i < idx.length; i += 3) {
    const t = new T.Triangle(
      vertices[idx[i]],
      vertices[idx[i + 1]],
      vertices[idx[i + 2]],
    );
    if (t.a.y > m.rig["eye.L"].origin.y - 0.05) triangles.push(t);
  }
  const nearest = new T.Vector3();
  const distances = full
    .map((path) => {
      let d = Infinity;
      for (const tri of triangles) {
        if (tri.a.distanceToSquared(path[0]) > 0.0025) continue;
        d = Math.min(
          d,
          tri.closestPointToPoint(path[0], nearest).distanceTo(path[0]),
        );
      }
      return d * 1000;
    })
    .sort((a, b) => a - b);
  console.log(
    p.name,
    full.length,
    fine.length,
    distances[Math.floor(0.99 * full.length)],
    distances.at(-1),
  );
  assert(distances.at(-1) < 0.25, "Root outside the 0.25 mm tolerance");
  m.dispose();
}
