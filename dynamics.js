import * as T from "three";

// Fit a conservative rear clearance envelope to the actual clothed body.
// Sample in horizontal bands and smooth over neighbouring bands. The
// envelope is in rest space, so extreme neck rotations can still intersect.
export function tailShapes(group, rig, p) {
  if (!["ponytail01", "braid01"].includes(p.hair)) return;
  const eye = rig["eye.L"].origin;
  const back = new Float32Array(80).fill(Infinity);
  const a = group.getObjectByName("Outfit").geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    if (Math.abs(a.getX(i)) > 0.13) continue;
    const band = Math.round((eye.y - a.getY(i)) * 100);
    if (band >= 0 && band < 80) back[band] = Math.min(back[band], a.getZ(i));
  }
  const clearance = back.map(
    (_, i) => Math.min(...back.slice(Math.max(0, i - 3), i + 4)) - 0.009,
  );
  for (const label of ["Hair", "Fibres"]) {
    const mesh = group.getObjectByName(label);
    if (!mesh) continue;
    const g = mesh.geometry,
      pos = g.attributes.position;
    const fields = [
      "TailLeft",
      "TailRight",
      "TailLift",
      "ContactUpper",
      "ContactMiddle",
      "ContactLower",
    ].map((name) => {
      const attr = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
      attr.name = name;
      return attr;
    });
    const step = label === "Fibres" ? 2 : 1;
    for (let i = 0; i < pos.count; i += step) {
      const y = eye.y - pos.getY(i),
        z = pos.getZ(i);
      const anchor =
        T.MathUtils.smoothstep(eye.z - z, 0.14, 0.2) *
        T.MathUtils.smoothstep(y, 0.018, 0.155);
      if (eye.z - z <= 0.1 || y <= 0.018) continue;
      const radius = anchor * Math.max(0, y - 0.025);
      const band = Math.round(y * 100);
      if (Number.isFinite(clearance[band])) {
        const correction =
          T.MathUtils.clamp(z - clearance[band], 0, 0.045) * anchor;
        for (let j = i; j < i + step; j++)
          pos.setZ(j, pos.getZ(j) - correction);
      }
      // Blend three overlapping contact zones. Use the same basis on both
      // edges of each ribbon so the solver cannot spread a strand apart.
      const gate =
        T.MathUtils.smoothstep(eye.z - z, 0.1, 0.15) *
        T.MathUtils.smoothstep(y, 0.035, 0.115);
      const mid = p.hair === "braid01" ? 0.29 : 0.18;
      const u = T.MathUtils.clamp((y - mid) / (mid - 0.105), -1, 1);
      const low = Math.max(0, u),
        high = Math.max(0, -u);
      for (let j = i; j < i + step; j++) {
        fields[3].setZ(j, -0.105 * gate * high);
        fields[4].setZ(j, -0.105 * gate * (1 - low - high));
        fields[5].setZ(j, -0.105 * gate * low);
        fields[0].setXYZ(j, 0.19 * radius, 0.018 * radius, -0.028 * radius);
        fields[1].setXYZ(j, -0.19 * radius, 0.018 * radius, -0.028 * radius);
        fields[2].setXYZ(j, 0, 0.026 * radius, -0.135 * radius);
      }
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = fields;
    mesh.updateMorphTargets();
  }
}

// Integrate several periods of a damped pendulum before sampling a loop.
// Split signed swing for glTF importers that clamp negative shape weights.
export function tailSolver() {
  const cache = new Map();
  return (p, time, values) => {
    if (!["ponytail01", "braid01"].includes(p.hair) || time === null) return;
    const key = p.hair + p.motion;
    if (!cache.has(key)) {
      const omega = Math.sqrt(9.81 / (p.hair === "braid01" ? 0.29 : 0.155));
      const loop = [];
      let x = 0,
        v = 0;
      for (let i = -1920; i < 480; i++) {
        const phase = (i * Math.PI) / 240;
        const drive =
          p.motion === "Walk"
            ? Math.sin(4 * phase) * 1.12
            : p.motion === "Wave"
              ? 0.35 * Math.sin(2 * phase)
              : 0.07 * Math.sin(phase);
        v += ((drive - x) * omega ** 2 - 1.05 * omega * v) / 120;
        x += v / 120;
        if (i >= 0)
          loop.push([
            T.MathUtils.clamp(x, -1, 1),
            Math.min(1, (Math.abs(v) / omega) * 0.62 + x * x * 0.26),
          ]);
      }
      cache.set(key, loop);
    }
    const [x, lift] = cache.get(key)[Math.round(time * 120) % 480];
    values.TailLeft = Math.max(0, x) * p.sway;
    values.TailRight = Math.max(0, -x) * p.sway;
    values.TailLift = lift * p.sway;
  };
}

// Evaluate posed cloth in the upper spine's frame. Bin rear triangles by
// height to avoid testing every triangle against each moving hair sample.
export function contactSolver(group, rig, p) {
  if (!["braid01", "ponytail01"].includes(p.hair)) return () => {};
  const jacket = group.getObjectByName("Outfit"),
    cap = group.getObjectByName("Hair"),
    fibres = group.getObjectByName("Fibres");
  const geo = jacket.geometry,
    idx = geo.index.array;
  const pts = Array.from(
    { length: geo.attributes.position.count },
    () => new T.Vector3(),
  );
  const active = [],
    faces = [];
  const used = new Set();
  const eye = rig["eye.L"].origin;
  const v = new T.Vector3(),
    inv = new T.Matrix4(),
    spine = rig.spine02.bone;
  const inverse = cap.skeleton.boneInverses[cap.skeleton.bones.indexOf(spine)];
  const bins = Array.from({ length: 70 }, () => []);
  const band = (y) => Math.floor((eye.y - y) * 100);
  for (let i = 0; i < idx.length; i += 3) {
    let near = false;
    for (let j = 0; j < 3; j++) {
      v.fromBufferAttribute(geo.attributes.position, idx[i + j]);
      if (Math.abs(v.x) < 0.22 && v.z < 0.02 && band(v.y) < 70) near = true;
    }
    if (!near) continue;
    for (let j = 0; j < 3; j++) used.add(idx[i + j]);
    faces.push(i);
  }
  const vertices = [...used];
  const coeff = cap.geometry.morphAttributes.position.slice(3);
  for (let i = 0; i < cap.geometry.attributes.position.count; i += 3) {
    const weights = coeff.map((a) => -a.getZ(i)),
      strength = weights.reduce((a, b) => a + b);
    if (
      strength > 0.04 &&
      cap.geometry.morphAttributes.position[0].getX(i) > 0.002
    )
      active.push({ i, weights });
  }
  const need = new Float32Array(3);
  return (settings) => {
    if (!settings.contact) return;
    inv.multiplyMatrices(spine.matrixWorld, inverse).invert();
    for (const i of vertices)
      jacket.getVertexPosition(i, pts[i]).applyMatrix4(inv);
    for (const bin of bins) bin.length = 0;
    for (const i of faces) {
      const a = pts[idx[i]],
        b = pts[idx[i + 1]],
        c = pts[idx[i + 2]];
      if (Math.min(a.z, b.z, c.z) > 0) continue;
      const end = Math.min(69, band(Math.min(a.y, b.y, c.y)));
      for (let j = Math.max(0, band(Math.max(a.y, b.y, c.y))); j <= end; j++)
        bins[j].push(i);
    }
    need.fill(0);
    for (const { i, weights } of active) {
      cap.getVertexPosition(i, v).applyMatrix4(inv);
      const bin = bins[band(v.y)];
      if (!bin) continue;
      let depth = Infinity;
      for (const j of bin) {
        const a = pts[idx[j]],
          b = pts[idx[j + 1]],
          c = pts[idx[j + 2]];
        if (v.x < Math.min(a.x, b.x, c.x) || v.x > Math.max(a.x, b.x, c.x))
          continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          ex = c.x - a.x,
          ey = c.y - a.y;
        const det = dx * ey - dy * ex;
        if (Math.abs(det) < 1e-10) continue;
        const s = ((v.x - a.x) * ey - (v.y - a.y) * ex) / det;
        const t = (dx * (v.y - a.y) - dy * (v.x - a.x)) / det;
        if (s >= 0 && t >= 0 && s + t <= 1)
          depth = Math.min(depth, a.z + s * (b.z - a.z) + t * (c.z - a.z));
      }
      const gap = v.z - depth + 0.006;
      if (gap <= 0 || depth > 0) continue;
      const square = weights.reduce((sum, w) => sum + w * w, 0);
      for (let j = 0; j < 3; j++)
        need[j] = Math.max(need[j], Math.min(1, (gap * weights[j]) / square));
    }
    for (const mesh of [cap, fibres])
      if (mesh)
        for (let j = 0; j < 3; j++)
          mesh.morphTargetInfluences[3 + j] = need[j] * settings.contact * 0.01;
  };
}
