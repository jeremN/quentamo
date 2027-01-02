import { strandMesh } from "./strand.js";
import { fringe } from "./hairline.js";
import * as T from "three";
const V = T.Vector3;
export function groom(hair, packed, settings, rig, skin) {
  const swept = settings.hair === "short04";
  const roots = fringe(skin, hair, rig, settings);
  const a = hair.geometry.attributes,
    index = hair.geometry.index.array;
  const max = Math.floor(((packed.length / 27) * settings.fibres) / 100);
  const count = (max + roots.length) * 18,
    xyz = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    uv = new Float32Array(count * 2),
    colors = new Float32Array(count * 3),
    bones = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4),
    faces = [];
  const points = Array.from({ length: 9 }, () => ({
    p: new V(),
    n: new V(),
    u: new T.Vector2(),
    id: 0,
  }));
  const scratch = new V(),
    side = new V(),
    direction = new V(),
    normal = new V();
  const center = rig["eye.L"].origin.clone();
  center.x = 0;
  center.z -= 0.087;
  let seed = 147381,
    used = 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < max; i++) {
    let length = 0,
      broken = false;
    for (let j = 0; j < 9; j++) {
      const { p, n, u } = points[j],
        k = i * 27 + j * 3;
      const b = packed[k + 1] / 255,
        c = packed[k + 2] / 255,
        tri = packed[k] * 3;
      const coeff = [1 - b - c, b, c];
      p.setScalar(0);
      n.setScalar(0);
      u.setScalar(0);
      for (let m = 0; m < 3; m++) {
        const v = index[tri + m],
          w = coeff[m];
        p.addScaledVector(scratch.fromBufferAttribute(a.position, v), w);
        n.addScaledVector(scratch.fromBufferAttribute(a.normal, v), w);
        u.x += a.uv.getX(v) * w;
        u.y += a.uv.getY(v) * w;
      }
      points[j].id = index[tri + coeff.indexOf(Math.max(...coeff))];
      if (j) {
        const d = p.distanceTo(points[j - 1].p);
        if (d > 0.039 || d < 1e-7) {
          broken = true;
          break;
        }
        length += d;
      }
      n.normalize();
      if (n.dot(scratch.copy(p).sub(center)) < 0) n.negate();
    }
    if (broken || length < 0.006 || length > 0.24) continue;
    if (points[0].p.z < points[8].p.z) points.reverse();
    const loose = random() < settings.flyaways / 500;
    const lift =
      (swept ? Math.min(0.78, length / 0.052) : 1) *
      (0.0006 +
        random() * 0.003 +
        (Math.min(0.01, length * 0.12) * settings.volume) / 100) *
      (loose ? 1.9 : 1);
    const width =
      (swept ? 0.46 : 1) * (0.00018 + random() * 0.00033) * (loose ? 0.55 : 1);
    const light = swept
      ? 1.1 + 1.1 * random() ** 2
      : 0.62 + 1.62 * random() ** 2;
    const wave = random() * Math.PI * 2;
    for (let j = 0; j < 9; j++) {
      const t = j / 8,
        { p, n, u, id } = points[j];
      direction
        .subVectors(points[Math.min(8, j + 1)].p, points[Math.max(0, j - 1)].p)
        .normalize();
      side.crossVectors(n, direction).normalize();
      normal
        .copy(n)
        .addScaledVector(side, 0.13 * Math.sin(wave + t * 3))
        .normalize();
      const h =
        Math.sin(t * Math.PI) * lift + (loose ? 0.005 * t : 0) - 0.00025;
      const radius = width * (1 - 0.92 * t ** 3);
      for (let edge = 0; edge < 2; edge++) {
        const idx = used + j * 2 + edge;
        scratch
          .copy(p)
          .addScaledVector(n, h)
          .addScaledVector(
            side,
            (edge ? radius : -radius) +
              (swept ? 0.00041 : 0.00085) * Math.sin(5 * t + wave),
          )
          .toArray(xyz, idx * 3);
        normal.toArray(normals, idx * 3);
        u.toArray(uv, idx * 2);
        colors.fill(light * (0.55 + 0.62 * t), idx * 3, idx * 3 + 3);
        for (let l = 0; l < 4; l++) {
          bones[idx * 4 + l] = a.skinIndex.array[id * 4 + l];
          weights[idx * 4 + l] = a.skinWeight.array[id * 4 + l];
        }
      }
      const v = used + j * 2;
      if (j) faces.push(v - 2, v, v - 1, v, v + 1, v - 1);
    }
    used += 18;
  }
  const head = hair.skeleton.bones.indexOf(rig.head.bone);
  for (const path of roots) {
    const width = path.radius;
    const light = path.pigment;
    for (let j = 0; j < 9; j++) {
      const t = j / 8,
        v = used + j * 2;
      direction
        .subVectors(path[Math.min(j + 1, 8)], path[Math.max(0, j - 1)])
        .normalize();
      normal.copy(path[j]).sub(center).normalize();
      side.crossVectors(normal, direction).normalize();
      for (let edge = 0; edge < 2; edge++) {
        const i = v + edge;
        scratch
          .copy(path[j])
          .addScaledVector(side, (edge ? 1 : -1) * width * (1 - 0.88 * t * t))
          .toArray(xyz, i * 3);
        normal.toArray(normals, i * 3);
        // Sample the opaque interior of the short04 crown.
        uv[i * 2] = 0.5;
        uv[i * 2 + 1] = 0.82 - 0.08 * t;
        colors.fill(light * (1.7 - 0.94 * t), i * 3, i * 3 + 3);
        bones[i * 4] = head;
        weights[i * 4] = 1;
      }
      if (j) faces.push(v - 2, v, v - 1, v, v + 1, v - 1);
    }
    used += 18;
  }
  if (!used) return null;
  const g = new T.BufferGeometry();
  for (const [key, arr, size] of [
    ["position", xyz, 3],
    ["normal", normals, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
    ["skinIndex", bones, 4],
    ["skinWeight", weights, 4],
  ])
    g.setAttribute(
      key,
      new T.BufferAttribute(arr.subarray(0, used * size), size),
    );
  g.setIndex(faces);
  const obj = strandMesh(
    g,
    hair.skeleton,
    "Fibres",
    hair.material.map,
    hair.material.color,
    settings.strandSheen,
  );
  obj.userData.hairline = roots.length;
  obj.userData.fineHairs = roots.filter((path) => path.fine).length;
  obj.userData.guides = used / 18;
  return obj;
}
