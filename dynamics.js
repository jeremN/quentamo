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
    const fields = ["TailLeft", "TailRight", "TailLift"].map((name) => {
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
      if (!anchor) continue;
      const radius = anchor * Math.max(0, y - 0.025);
      const band = Math.round(y * 100);
      if (Number.isFinite(clearance[band])) {
        const correction =
          T.MathUtils.clamp(z - clearance[band], 0, 0.045) * anchor;
        for (let j = i; j < i + step; j++)
          pos.setZ(j, pos.getZ(j) - correction);
      }
      for (let j = i; j < i + step; j++) {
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
