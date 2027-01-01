import { Vector3 } from "three";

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
  return (x, y) => map[y * 141 + x + 70];
}

export function fringe(skin, hair, rig, p) {
  // The swept-back cut exposes the entire forehead, with a continuous cap.
  if (p.hair !== "short04" || !p.hairline || !p.fibres) return [];
  const eye = rig["eye.L"].origin.clone(),
    scale = 30 / eye.x;
  eye.x = 0;
  const face = depth(skin, eye, scale),
    cap = depth(hair, eye, scale, opacity(hair.material.map.image));
  const paths = [];
  let seed = 2179;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let x = -62; x <= 62; x++) {
    let y = Math.max(23, Math.round(51 - Math.max(0, Math.abs(x) - 34) * 1.1));
    while (y < 95 && !(face(x, y) > -20 && cap(x, y) >= face(x, y))) y++;
    if (y === 95) continue;
    const n = Math.floor(p.hairline * p.fibres * 0.00155 + rand());
    for (let j = 0; j < n; j++) {
      const root =
        y + 0.9 - 3.2 * rand() ** 2 - 0.7 * Math.sin(x * 0.45) - rand();
      const length = 9 + rand() * 7,
        bend = rand() * 4 - 2,
        sweep = rand() * 3 - 1.2 - x * 0.045;
      const lift = 0.45 + rand() * 1.05,
        offset = rand() - 0.5;
      const path = [];
      for (let k = 0; k < 9; k++) {
        const t = k / 8,
          xx = x + offset + sweep * t + bend * Math.sin(t * Math.PI),
          yy = root + t * length;
        const u = Math.floor(xx),
          v = Math.floor(yy);
        const sample = (a, b) => Math.max(face(a, b), cap(a, b));
        const z =
          (1 - yy + v) *
            ((1 - xx + u) * sample(u, v) + (xx - u) * sample(u + 1, v)) +
          (yy - v) *
            ((1 - xx + u) * sample(u, v + 1) + (xx - u) * sample(u + 1, v + 1));
        if (
          !Number.isFinite(z) ||
          z < -22 ||
          Math.abs(z - face(Math.round(xx), Math.round(yy))) > 8
        )
          break;
        const point = new Vector3(
          xx,
          yy,
          z + lift * Math.sin(t * Math.PI) - 0.14,
        )
          .divideScalar(scale)
          .add(eye);
        if (k && point.distanceTo(path[k - 1]) > 0.006) break;
        path.push(point);
      }
      if (path.length === 9) paths.push(path);
    }
  }
  for (const side of [-1, 1]) {
    const skinSide = depth(skin, eye, scale, null, side);
    const hairSide = depth(
      hair,
      eye,
      scale,
      opacity(hair.material.map.image),
      side,
    );
    for (let row = 21; row <= 95; row++) {
      let edge = 57;
      while (
        edge > 0 &&
        !(
          skinSide(edge, row) > 43 && hairSide(edge, row) >= skinSide(edge, row)
        )
      )
        edge--;
      if (!edge || hairSide(edge, row) - skinSide(edge, row) > 6) continue;
      const count = Math.floor(p.hairline * p.fibres * 0.00175 + rand());
      for (let j = 0; j < count; j++) {
        const forward = 0.35 + 3.9 * rand() ** 2 + 0.65 * Math.sin(row * 0.32);
        const length = 4 + rand() * 8;
        const rise = 2.3 + rand() * 4;
        const curl = rand() * 2.2 - 1.1;
        const lift = 0.38 + rand() * 0.84;
        const start = row + rand() - 0.5;
        const path = [];
        for (let k = 0; k < 9; k++) {
          const t = k / 8,
            arc = Math.sin(t * Math.PI);
          const x = edge + forward - length * t;
          const y = start + rise * t + curl * arc;
          const u = Math.floor(x),
            v = Math.floor(y);
          const sample = (a, b) => Math.max(skinSide(a, b), hairSide(a, b));
          const z =
            (v + 1 - y) *
              ((u + 1 - x) * sample(u, v) + (x - u) * sample(u + 1, v)) +
            (y - v) *
              ((u + 1 - x) * sample(u, v + 1) + (x - u) * sample(u + 1, v + 1));
          const surface = skinSide(Math.round(x), Math.round(y));
          if (
            !Number.isFinite(z) ||
            surface < 42 ||
            Math.abs(z - surface) > (k ? 6 : 1.6)
          )
            break;
          const point = new Vector3(
            side * (z + lift * arc - 0.14),
            y - 44,
            x - 40,
          )
            .divideScalar(scale)
            .add(eye);
          if (k && point.distanceTo(path[k - 1]) > 0.004) break;
          path.push(point);
        }
        if (path.length === 9) paths.push(path);
      }
    }
  }
  return paths;
}
