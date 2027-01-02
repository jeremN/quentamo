import { MathUtils, Vector3 } from "three";

// Project only the forehead into a small depth buffer in head-local millimetres.
// Recompute after morphing to keep roots attached across head shapes.
const masks = new WeakMap();
function opacity(image) {
  if (!image) return null;
  if (!masks.has(image)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, 256, 256);
    masks.set(image, ctx.getImageData(0, 0, 256, 256).data);
  }
  return masks.get(image);
}

function depth(mesh, eye, scale, mask, side = 0) {
  const uv = mesh.geometry.attributes.uv.array;
  const a = mesh.geometry.attributes.position,
    indices = mesh.geometry.index.array;
  const map = new Float32Array(141 * 111).fill(-Infinity);
  const vertices = Array.from({ length: a.count }, (_, i) =>
    new Vector3().fromBufferAttribute(a, i).sub(eye).multiplyScalar(scale),
  );
  // In side view depth runs along the head's lateral axis. The offsets
  // keep both the temple and sideburn inside the existing millimetre grid.
  if (side) for (const v of vertices) v.set(v.z + 40, v.y + 44, side * v.x);
  for (let i = 0; i < indices.length; i += 3) {
    const [p, q, r] = [
      vertices[indices[i]],
      vertices[indices[i + 1]],
      vertices[indices[i + 2]],
    ];
    if (Math.max(p.y, q.y, r.y) < 12 || Math.min(p.y, q.y, r.y) > 110) continue;
    const det = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
    if (Math.abs(det) < 1e-6) continue;
    const ymax = Math.min(110, Math.max(p.y, q.y, r.y)),
      xmax = Math.min(70, Math.max(p.x, q.x, r.x));
    for (
      let y = Math.max(12, Math.ceil(Math.min(p.y, q.y, r.y)));
      y <= ymax;
      y++
    )
      for (
        let x = Math.max(-70, Math.ceil(Math.min(p.x, q.x, r.x)));
        x <= xmax;
        x++
      ) {
        const b = ((x - p.x) * (r.y - p.y) - (y - p.y) * (r.x - p.x)) / det;
        const c = ((y - p.y) * (q.x - p.x) - (x - p.x) * (q.y - p.y)) / det;
        if (b < 0 || c < 0 || b + c > 1) continue;
        if (mask) {
          const at = (d) =>
            uv[2 * indices[i] + d] * (1 - b - c) +
            uv[2 * indices[i + 1] + d] * b +
            uv[2 * indices[i + 2] + d] * c;
          const sx = Math.min(255, Math.floor(at(0) * 256)),
            sy = Math.min(255, Math.floor((1 - at(1)) * 256));
          if (mask[4 * (sy * 256 + sx) + 3] < 125) continue;
        }
        const k = y * 141 + x + 70;
        map[k] = Math.max(map[k], p.z * (1 - b - c) + q.z * b + r.z * c);
      }
  }
  return (x, y) =>
    Math.abs(x) <= 70 && y >= 12 && y <= 110
      ? map[y * 141 + x + 70]
      : -Infinity;
}

export function fringe(skin, hair, rig, p) {
  // The swept-back cut exposes the entire forehead, with a continuous cap.
  if (p.hair !== "short04" || !p.hairline || !p.fibres) return [];
  const eye = rig["eye.L"].origin.clone(),
    scale = 30 / eye.x;
  eye.x = 0;
  const paths = [];
  const mask = opacity(hair.material.map.image);
  const softness = p.hairSoftness * 0.01;
  // Each follicle has its own stable random stream. Changing density
  // reveals additional hairs without moving the ones already present.
  for (const side of [0, -1, 1]) {
    const face = depth(skin, eye, scale, null, side);
    const cap = depth(hair, eye, scale, mask, side);
    const at = (map, u, v) => (side ? map(-v, u) : map(u, v));
    const valid = (u, v) =>
      at(face, u, v) > (side ? 43 : -21) && at(cap, u, v) >= at(face, u, v);
    const first = side ? 21 : -60,
      last = side ? 95 : 60;
    const edge = new Map();
    for (let u = first; u <= last; u++) {
      let v = side
        ? -57
        : Math.max(27, Math.round(51 - Math.max(0, Math.abs(u) - 34) * 1.1));
      const end = side ? 0 : 95;
      while (v < end && !(valid(u, v) && (valid(u, v + 1) || valid(u, v + 2))))
        v++;
      if (v < end) edge.set(u, v);
    }
    for (const [u, border] of edge) {
      const neighbors = [-2, -1, 0, 1, 2]
        .map((d) => edge.get(u + d) ?? border)
        .sort((a, b) => a - b);
      const line = MathUtils.lerp(border, neighbors[2], 0.64);
      const density = p.hairline * p.fibres * (side ? 0.00165 : 0.00225);
      for (let j = 0; j < Math.ceil(density); j++) {
        let seed =
          Math.imul(u + 100 + side * 211, 747796405) ^
          Math.imul(j + 13, 2891336453);
        const rand = () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        rand();
        rand();
        if (j + rand() >= density) continue;
        // Interleave shorter, finer hairs with terminal follicles. Keep
        // their emergence correlated in loose groups along the border.
        const group =
          Math.sin(u * 0.39 + side) + 0.55 * Math.sin(u * 0.13 + 1.3);
        const fine = rand() < 0.44 * softness;
        const spread = (side ? 3.4 : 4.6) * softness;
        const start =
          line -
          0.45 -
          rand() ** 2 * (1.9 + spread) -
          softness * (group * 0.85 + (fine ? 1.5 : 0));
        const offset = rand() - 0.5;
        const reach =
          (fine ? 3.4 + rand() * 5 : 8 + rand() * 7) * (side ? 0.77 : 1);
        const drift = side
          ? 2 + rand() * 4
          : 1.55 - u * 0.054 + group * 1.35 + (rand() - 0.5) * 2;
        const bend = (rand() - 0.5) * (fine ? 3.6 : 1.85) + group * 0.38;
        const lift = 0.48 + rand() * (fine ? 0.55 : 1.08);
        const path = [];
        for (let k = 0; k < 9; k++) {
          const t = k / 8,
            arc = Math.sin(t * Math.PI);
          const a = u + offset + drift * t + bend * arc,
            b = start + t * reach;
          const x = side ? -b : a,
            y = side ? a : b;
          const i = Math.floor(x),
            l = Math.floor(y);
          function sample(dx, dy) {
            const skinDepth = face(i + dx, l + dy);
            // Roots emerge from the skin even under overlapping hair cards.
            const gap = cap(i + dx, l + dy) - skinDepth;
            return (
              skinDepth +
              MathUtils.clamp(gap, 0, 5) * MathUtils.smoothstep(t, 0, 0.53)
            );
          }
          const z =
            MathUtils.lerp(
              MathUtils.lerp(sample(0, 0), sample(1, 0), x - i),
              MathUtils.lerp(sample(0, 1), sample(1, 1), x - i),
              y - l,
            ) +
            lift * arc -
            0.09 +
            0.18 * t;
          if (!Number.isFinite(z) || z < (side ? 42 : -24)) break;
          const point = (
            side ? new Vector3(side * z, y - 44, x - 40) : new Vector3(x, y, z)
          )
            .divideScalar(scale)
            .add(eye);
          if (k && point.distanceTo(path[k - 1]) > (side ? 0.004 : 0.005))
            break;
          path.push(point);
        }
        if (path.length === 9) {
          path.fine = fine;
          path.radius =
            (fine ? 0.032 + rand() * 0.023 : 0.048 + rand() * 0.039) / scale;
          path.pigment = (fine ? 7.8 : 3.5) * (0.75 + rand() * 0.85);
          paths.push(path);
        }
      }
    }
  }
  return paths;
}
