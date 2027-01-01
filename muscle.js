import * as T from "three";
// Segment, distal joint, facing, peak position, peak displacement in metres.
const regions = {
  Biceps: ["upperarm01", "lowerarm01", 1, 0.54, 0.012],
  Triceps: ["upperarm01", "lowerarm01", -1, 0.43, 0.009],
  Forearm: ["lowerarm01", "wrist", 1, 0.32, 0.006],
  Quads: ["upperleg01", "lowerleg01", 1, 0.52, 0.014],
  Hamstrings: ["upperleg01", "lowerleg01", -1, 0.46, 0.01],
  Calf: ["lowerleg01", "foot", -1, 0.34, 0.01],
};
export const muscleNames = Object.keys(regions);
export function muscleShapes(g, rig, skeleton, p, cloth) {
  const { position, skinWeight, skinIndex } = g.attributes;
  const targets = (g.morphAttributes.position ??= []);
  g.morphTargetsRelative = true;
  const point = new T.Vector3(),
    normal = new T.Vector3(),
    tangent = new T.Vector3(),
    radial = new T.Vector3();
  for (const side of ["L", "R"])
    for (const [name, [start, end, front, peak, size]] of Object.entries(
      regions,
    )) {
      const a = rig[start + "." + side].origin,
        b = rig[end + "." + side].origin;
      const axis = b.clone().sub(a),
        length = axis.length();
      axis.normalize();
      const segment = start.slice(0, -2);
      const relevant = skeleton.bones.map(
        (b) => b.name.startsWith(segment) && b.name.endsWith("." + side),
      );
      const out = new Float32Array(position.count * 3);
      const strength =
        ((size * length) / (segment.endsWith("arm") ? 0.31 : 0.44)) *
        (0.68 + (p.muscle / 100) * 0.72);
      for (let i = 0; i < position.count; i++) {
        let influence = 0;
        for (let j = 0; j < 4; j++)
          if (relevant[skinIndex.array[i * 4 + j]])
            influence += skinWeight.array[i * 4 + j];
        if (influence < 0.025) continue;
        point.fromBufferAttribute(position, i).sub(a);
        const t = point.dot(axis) / length;
        if (t <= 0 || t >= 1) continue;
        radial
          .copy(point)
          .addScaledVector(axis, -t * length)
          .normalize();
        const facing = T.MathUtils.smoothstep(front * radial.z, -0.31, 0.86);
        const envelope =
          Math.sin(t * Math.PI) * Math.exp(-((t - peak) ** 2) / 0.079);
        const bulge = strength * influence * facing * envelope;
        // Tangential transport towards the muscle belly fades at the tendons.
        // Project the limb direction into the local tangent plane so the extra
        // motion moves texture landmarks without inflating the surface.
        normal.fromBufferAttribute(g.attributes.normal, i).normalize();
        tangent.copy(axis).addScaledVector(normal, -axis.dot(normal));
        const slide =
          Math.tanh((peak - t) * 7) *
          bulge *
          p.glide *
          0.0065 *
          (cloth ? 0.28 : 1);
        radial
          .multiplyScalar(bulge * (cloth ? 1.06 : 1))
          .addScaledVector(axis, -0.28 * bulge)
          .addScaledVector(tangent, slide)
          .toArray(out, 3 * i);
      }
      const shape = new T.BufferAttribute(out, 3);
      shape.name = name + side;
      targets.push(shape);
    }
}
export function angles(p, s, time, leg) {
  const phase = time === null ? 0 : time * Math.PI * 2;
  const walk = time !== null && p.motion === "Walk",
    wave = time !== null && p.motion === "Wave";
  const greeting =
    wave && s === -1
      ? Math.sin((Math.PI * Math.min(1, time / 0.72, (4 - time) / 0.72)) / 2) **
        2
      : 0;
  const swing = walk ? s * Math.sin(phase) : 0;
  const scale = p.height / 180;
  const lift = 0.093 * scale * Math.max(0, s * Math.cos(phase)) ** 2;
  const [hip, knee] = walk
    ? leg(swing * 0.212 * scale, lift, (0.012 + 0.033 * swing ** 2) * scale)
    : [p.stride * 0.005 * s, p.knee * 0.01];
  const curl =
    time !== null && p.motion === "Curl"
      ? Math.sin((Math.PI * time) / 4) ** 2
      : 0;
  const bend =
    T.MathUtils.lerp(p.bend * 0.014, 1.52, curl) +
    (walk ? 0.13 * (1 + swing) : 0);
  const flex = bend * (1 - greeting),
    roll = greeting * (1.17 + 0.27 * Math.sin(phase * 2));
  return {
    hip,
    curling: time !== null && p.motion === "Curl",
    grip: T.MathUtils.lerp(p.grip, Math.max(p.grip, 72), curl),
    knee,
    bend,
    greeting,
    swing,
    flex,
    roll,
    load: walk ? Math.max(0, -s * Math.cos(phase)) : 0,
  };
}
// Estimate the radial insertion at 18% of the forearm. The bind pose
// already bends the arm, so measure shortening against its actual length.
function insertionPath(rig, side, axis) {
  const origin = (name) => rig[name + "." + side].origin;
  const upper = origin("lowerarm01").clone().sub(origin("upperarm01"));
  const insertion = origin("wrist")
    .clone()
    .sub(origin("lowerarm01"))
    .multiplyScalar(0.18);
  const rest = upper.clone().add(insertion).length();
  const rotation = new T.Euler(),
    rotated = new T.Vector3();
  return (flex, roll, curling) => {
    if (curling) rotated.copy(insertion).applyAxisAngle(axis, flex);
    else rotated.copy(insertion).applyEuler(rotation.set(-flex, 0, -roll));
    return Math.max(0, 1 - rotated.add(upper).length() / rest);
  };
}
function excitation(p, state, path) {
  const { flex, roll, knee, hip, load, greeting } = state;
  const cosine = Math.cos(flex) * Math.cos(roll);
  const shortening = path(flex, roll, state.curling);
  const effort = p.effort * 0.01;
  return [
    shortening * 5.4 + effort * 0.56,
    effort * (0.32 + 0.46 * cosine) + 0.27 * greeting,
    state.grip * 0.0078 + shortening * 1.6 + effort * 0.36,
    load * 0.62 + knee * 0.21 + effort * 0.56,
    knee * 0.81 + Math.max(0, hip) * 0.6 + effort * 0.27,
    load * 0.48 + Math.max(0, hip + knee) * 0.69 + effort * 0.28,
  ].map((x) => T.MathUtils.clamp(x, 0, 1));
}
// Cache one periodic solve per side and pose. No integration during scrubbing.
export function muscleSolver(wasm, legs, rig, joints) {
  const paths = {
    L: insertionPath(rig, "L", joints.AxisL),
    R: insertionPath(rig, "R", joints.AxisR),
  };
  const loops = new Map();
  return (p, s, t, values) => {
    const side = s === 1 ? "L" : "R",
      leg = legs[side];
    let output;
    if (t === null)
      output = excitation(p, angles(p, s, null, leg), paths[side]).map(
        (a) => ((1 - 0.28 * a) ** -0.5 - 1) / (0.72 ** -0.5 - 1),
      );
    else {
      const key = p.motion + side;
      const signature = [
        p.grip,
        p.bend,
        p.effort,
        p.knee,
        p.stride,
        p.height,
      ].join("/");
      if (loops.get(key)?.signature !== signature) {
        const drives = Array.from({ length: 480 }, (_, i) =>
          excitation(p, angles(p, s, i / 120, leg), paths[side]),
        );
        const curves = muscleNames.map((_, j) => {
          const input = new Float32Array(
            wasm.memory.buffer,
            wasm.excitation(),
            480,
          );
          for (let i = 0; i < 480; i++) input[i] = drives[i][j];
          return new Float32Array(
            wasm.memory.buffer,
            wasm.response(),
            480,
          ).slice();
        });
        loops.set(key, { signature, curves });
      }
      output = loops.get(key).curves.map((a) => a[Math.round(t * 120) % 480]);
    }
    muscleNames.forEach(
      (name, i) => (values[name + side] = output[i] * p.response),
    );
  };
}
