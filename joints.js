import { BufferAttribute, Vector3, MathUtils, Quaternion } from "three";

const V = Vector3;
const joints = [
  ["Elbow", "upperarm01", "lowerarm01", "wrist", 0.115, -1.7],
  ["Knee", "upperleg01", "lowerleg01", "foot", 0.155, 1.35],
];

// Signed tetrahedra with the joint pivot as common apex. This closes the
// local patch at its two cut rings, including vertices hidden by clothing.
function volume(vertices, faces) {
  const cross = new V();
  let sum = 0;
  for (let i = 0; i < faces.length; i += 3)
    sum += vertices[faces[i]].dot(
      cross.crossVectors(vertices[faces[i + 1]], vertices[faces[i + 2]]),
    );
  return sum / 6;
}

function calibrate(samples, idx, angle, axis) {
  const remap = new Map(samples.map((v, i) => [v.id, i])),
    faces = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = remap.get(idx[i]),
      b = remap.get(idx[i + 1]),
      c = remap.get(idx[i + 2]);
    if (a !== undefined && b !== undefined && c !== undefined)
      faces.push(a, b, c);
  }
  const rest = volume(
    samples.map((s) => s.p),
    faces,
  );
  const positions = samples.map(() => new V());
  const weights = [0];
  for (let k = 1; k <= 5; k++) {
    const rotation = new Quaternion().setFromAxisAngle(axis, (angle * k) / 5);
    const transform = (v, w) =>
      v.clone().lerp(v.clone().applyQuaternion(rotation), w);
    const bent = samples.map((s) => transform(s.p, s.w));
    const delta = samples.map((s) => transform(s.d, s.w));
    let low = 0,
      high = 1;
    if (rest > 1e-8 && volume(bent, faces) < rest) {
      for (let iteration = 0; iteration < 10; iteration++) {
        const mid = (low + high) * 0.5;
        for (let j = 0; j < positions.length; j++)
          positions[j].copy(bent[j]).addScaledVector(delta[j], mid);
        if (volume(positions, faces) < rest) low = mid;
        else high = mid;
      }
    } else high = 0;
    weights.push((low + high) * 0.5);
  }
  return (radians) => {
    const t = MathUtils.clamp(Math.abs(radians / angle) * 5, 0, 5),
      i = Math.min(4, Math.floor(t));
    return MathUtils.lerp(weights[i], weights[i + 1], t - i);
  };
}

export function jointShapes(g, rig, skeleton, skinIndices, curves, glide) {
  const { position, skinWeight, skinIndex } = g.attributes;
  for (const side of ["L", "R"])
    for (const [name, start, joint, end, size, angle] of joints) {
      const suffix = "." + side,
        pivot = rig[joint + suffix].origin;
      const radius = (size * rig.head.origin.y) / 1.64;
      const proximal = pivot
        .clone()
        .sub(rig[start + suffix].origin)
        .normalize();
      const distal = rig[end + suffix].origin.clone().sub(pivot).normalize();
      const branch = skeleton.bones.map((b) => {
        for (let node = b; node; node = node.parent)
          if (node === rig[joint + suffix].bone) return true;
        return false;
      });
      const out = new Float32Array(position.count * 3),
        samples = [];
      const p = new V(),
        axis = new V();
      for (let id = 0; id < position.count; id++) {
        p.fromBufferAttribute(position, id).sub(pivot);
        const distance = p.length() / radius;
        if (distance >= 1) continue;
        let w = 0,
          total = 0;
        for (let j = 0; j < 4; j++) {
          const value = skinWeight.getComponent(id, j);
          total += value;
          if (branch[skinIndex.getComponent(id, j)]) w += value;
        }
        w /= total || 1;
        axis.copy(proximal).lerp(distal, w).normalize();
        // Spread compression across the surrounding tissue and taper to zero
        // before the boundary. The envelope limits the corrective on loose cloth.
        const d = p.clone().addScaledVector(axis, -p.dot(axis));
        const envelope = 1 - MathUtils.smoothstep(distance, 0.4, 0.98);
        d.multiplyScalar(0.42 * envelope).clampLength(0, 0.15 * radius);
        // Slide away from the flexion crease, pinning the skin at the pivot
        // and patch boundary. The outer (extensor) side remains anchored.
        const normal = new V()
          .fromBufferAttribute(g.attributes.normal, id)
          .normalize();
        const along = p.dot(axis) / radius;
        const inner = MathUtils.smoothstep(
          (-Math.sign(angle) * d.z) / radius,
          0,
          0.12,
        );
        const tangent = axis.clone().addScaledVector(normal, -axis.dot(normal));
        d.addScaledVector(
          tangent,
          Math.tanh(5 * along) *
            inner *
            envelope *
            radius *
            0.00032 *
            glide *
            (skinIndices ? 1 : 0.28),
        );
        d.toArray(out, id * 3);
        if (skinIndices) samples.push({ id, p: p.clone(), d, w });
      }
      const key = name + side;
      if (skinIndices) {
        curves[key] = calibrate(samples, skinIndices, angle, new V(1, 0, 0));
        if (name === "Elbow") {
          const hinge = proximal.clone().cross(distal);
          if (hinge.lengthSq() < 1e-6) hinge.set(-1, 0, 0);
          curves["Axis" + side] = hinge.normalize();
          curves["Curl" + side] = calibrate(samples, skinIndices, 1.52, hinge);
          curves["Roll" + side] = calibrate(
            samples,
            skinIndices,
            1.48,
            new V(0, 0, -1),
          );
        }
      }
      const shape = new BufferAttribute(out, 3);
      shape.name = key;
      g.morphAttributes.position.push(shape);
    }
}
