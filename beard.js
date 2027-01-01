import { jawAngle } from "./mouth.js";
import {
  BufferGeometry,
  BufferAttribute,
  Vector3,
  Triangle,
  MathUtils,
} from "three";
import { strandMesh } from "./strand.js";

const { smoothstep } = MathUtils;
const V = Vector3;

// Fixed follicles on the undeformed face, indexed before hidden clothing
// faces are removed. A change of head shape never redistributes the roots.
export function follicles(base, skin) {
  const roots = [];
  let seed = 273531;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tri = new Triangle(),
    q = new V(),
    n = new V();
  for (let i = 0; i < skin.idx.length; i += 3) {
    const ids = skin.idx.slice(i, i + 3);
    tri.a.fromArray(base, skin.src[ids[0]] * 3);
    if (tri.a.y < 5.9 || tri.a.y > 7.23 || tri.a.z < 0.46) continue;
    tri.b.fromArray(base, skin.src[ids[1]] * 3);
    tri.c.fromArray(base, skin.src[ids[2]] * 3);
    tri.getNormal(n);
    if (n.z < -0.35 || n.y > 0.65) continue;
    const count = Math.floor(
      tri.getArea() *
        (tri.a.y > 6.61 && Math.abs(tri.a.x) < 0.29 ? 29000 : 11000) +
        rand(),
    );
    for (let j = 0; j < count; j++) {
      const s = Math.sqrt(rand()),
        b = s * rand(),
        w = [1 - s, b, s - b];
      q.copy(tri.a)
        .multiplyScalar(w[0])
        .addScaledVector(tri.b, w[1])
        .addScaledVector(tri.c, w[2]);
      const x = Math.abs(q.x),
        { y, z } = q;
      if (z < 0.65 || y < 6.04 || y > 7.09 || x > 0.73) continue;
      const front = smoothstep(z, 0.7, 0.98);
      const jaw =
        front *
        (1 - smoothstep(y, 6.25 + 1.02 * x, 6.46 + 0.94 * x)) *
        smoothstep(y, 6.05, 6.22) *
        smoothstep(z, 1.02 - 0.6 * x, 1.27 - 0.65 * x);
      const patch =
        (1 - smoothstep(x, 0.055, 0.14)) *
        (1 - smoothstep(y, 6.42, 6.48)) *
        smoothstep(z, 1.4, 1.47);
      const moustache =
        (1 - smoothstep(x, 0.18, 0.263)) *
        smoothstep(y, 6.693 - 0.205 * x, 6.713 - 0.205 * x) *
        (1 - smoothstep(y, 6.773 - 0.1 * x, 6.813 - 0.1 * x)) *
        smoothstep(z, 1.52 - 0.45 * x, 1.56 - 0.45 * x);
      const lip =
        smoothstep(x, 0.225, 0.276) +
        smoothstep(Math.abs(y - 6.606), 0.112, 0.15);
      const strength = Math.max(moustache, patch, jaw * Math.min(1, lip));
      if (strength < 0.001) continue;
      roots.push({
        ids,
        w,
        moustache: moustache > 0,
        threshold: rand() / strength,
        length: (0.5 + 0.62 * rand()) * (0.54 + 0.46 * Math.sqrt(strength)),
        curl: rand() - 0.5,
        tilt: rand() - 0.5,
        light: 0.48 + rand() ** 3 * 1.6,
      });
    }
  }
  return roots;
}

function interpolate(attr, root) {
  const p = new V(),
    a = new V();
  for (let k = 0; k < 3; k++)
    p.addScaledVector(a.fromBufferAttribute(attr, root.ids[k]), root.w[k]);
  return p;
}

function weights(a, root) {
  const sums = new Map();
  root.ids.forEach((v, k) => {
    for (let j = 0; j < 4; j++) {
      const bone = a.skinIndex.getComponent(v, j);
      sums.set(
        bone,
        (sums.get(bone) || 0) + root.w[k] * a.skinWeight.getComponent(v, j),
      );
    }
  });
  return [...sums].sort((a, b) => b[1] - a[1]).slice(0, 4);
}

export function growBeard(skin, field, p, rig) {
  const roots = field.filter(
    (r) => r.threshold < (r.moustache ? p.moustache : p.beard) * 0.01,
  );
  if (!roots.length) return null;
  const a = skin.geometry.attributes;
  const g = new BufferGeometry(),
    count = 6 * roots.length,
    faces = [];
  for (const [name, size] of [
    ["position", 3],
    ["normal", 3],
    ["uv", 2],
    ["color", 3],
    ["skinIndex", 4],
    ["skinWeight", 4],
  ]) {
    const type = name === "skinIndex" ? Uint16Array : Float32Array;
    g.setAttribute(name, new BufferAttribute(new type(size * count), size));
  }
  const out = g.attributes;
  roots.forEach((r, index) => {
    const origin = interpolate(a.position, r),
      n = interpolate(a.normal, r).normalize();
    const length =
      (0.001 + p.beardLength * 0.00013) * r.length * (r.moustache ? 0.58 : 1);
    const dir = new V(
      (r.moustache ? 0.72 : -0.53) *
        Math.tanh(origin.x / (r.moustache ? 0.004 : 0.021)) +
        0.67 * r.tilt +
        0.21 * Math.sin(460 * origin.x + 180 * origin.y),
      -1,
      r.tilt * 0.45,
    );
    dir.addScaledVector(n, -dir.dot(n)).normalize();
    const side = new V().crossVectors(n, dir).normalize();
    const influence = weights(a, r);
    for (let j = 0; j < 3; j++) {
      const t = j / 2;
      const point = origin
        .clone()
        .addScaledVector(dir, t * length)
        .addScaledVector(n, length * t * (0.81 - 0.42 * t) - 0.00012)
        .addScaledVector(
          side,
          length *
            (r.curl * t * t * 0.42 +
              Math.sin(t * Math.PI) *
                (0.06 * Math.sin(origin.x * 510) + r.curl * 0.21)),
        );
      const width = (0.000165 + 0.00007 * r.tilt) * [0.61, 0.93, 0.08][j];
      const shade = r.light * (0.8 + 0.6 * t);
      const v = index * 6 + j * 2;
      for (let edge = 0; edge < 2; edge++) {
        const i = v + edge;
        point
          .clone()
          .addScaledVector(side, edge ? width : -width)
          .toArray(out.position.array, i * 3);
        n.toArray(out.normal.array, i * 3);
        out.uv.setXY(i, edge, t);
        out.color.setXYZ(i, shade, shade, shade);
        influence.forEach(([bone, value], k) => {
          out.skinIndex.setComponent(i, k, bone);
          out.skinWeight.setComponent(i, k, value);
        });
      }
      if (j) faces.push(v - 2, v, v - 1, v, v + 1, v - 1);
    }
  });
  g.setIndex(faces);
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [];
  for (const target of skin.geometry.morphAttributes.position) {
    if (
      ![
        "smile",
        "frown",
        "pucker",
        "jawOpen",
        "lipPress",
        "upperLipRaise",
        "cornerL",
        "cornerR",
        "sneer",
        "cheekRaise",
        "smileFoldL",
        "smileFoldR",
      ].includes(target.name)
    )
      continue;
    const delta = new BufferAttribute(new Float32Array(count * 3), 3);
    delta.name = target.name;
    roots.forEach((root, i) => {
      const d = interpolate(target, root);
      for (let j = 0; j < 6; j++) d.toArray(delta.array, (6 * i + j) * 3);
    });
    if (delta.array.some((v) => v !== 0))
      g.morphAttributes.position.push(delta);
  }
  const beard = strandMesh(
    g,
    skin.skeleton,
    "Beard",
    null,
    p.beardTint,
    p.strandSheen,
  );
  beard.normalizeSkinWeights();
  correctJaw(skin, beard, roots, rig);
  beard.userData.guides = roots.length;
  return beard;
}

// A weighted average of skinned points is not the same as skinning their
// average. Bake that difference into the exported jaw-open shape at each
// follicle, including any weights dropped by glTF's four-bone limit.
function correctJaw(skin, beard, roots, rig) {
  const a = skin.geometry.attributes,
    b = beard.geometry.attributes;
  const getDelta = (m) =>
    m.geometry.morphAttributes.position[m.morphTargetDictionary.jawOpen];
  const from = getDelta(skin),
    to = getDelta(beard);
  if (!to) return;
  const chain = skin.skeleton.bones.map((bone) => {
    for (let p = bone; p; p = p.parent) if (p === rig.jaw.bone) return true;
    return false;
  });
  function jawWeight(attr, i) {
    let total = 0;
    for (let j = 0; j < 4; j++)
      if (chain[attr.skinIndex.getComponent(i, j)])
        total += attr.skinWeight.getComponent(i, j);
    return total;
  }
  const c = Math.cos(jawAngle) - 1,
    s = Math.sin(jawAngle);
  roots.forEach((root, index) => {
    const w = jawWeight(b, index * 6);
    let y = 0,
      z = 0;
    root.ids.forEach((v, j) => {
      const diff = (jawWeight(a, v) - w) * root.w[j];
      y += diff * (a.position.getY(v) + from.getY(v) - rig.jaw.origin.y);
      z += diff * (a.position.getZ(v) + from.getZ(v) - rig.jaw.origin.z);
    });
    const dy = c * y - s * z,
      dz = s * y + c * z,
      u = 1 + w * c,
      v = w * s,
      det = u * u + v * v;
    for (let i = index * 6; i < index * 6 + 6; i++) {
      to.setY(i, to.getY(i) + (u * dy + v * dz) / det);
      to.setZ(i, to.getZ(i) + (u * dz - v * dy) / det);
    }
  });
}
