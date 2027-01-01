import { MathUtils } from "three";

// The source mouth-open target already includes mandibular rotation.
// Invert the weighted jaw transform at full opening, leaving a soft-tissue
// correction for glTF to apply BEFORE skinning. The teeth remain rigid.
export const jawAngle = 0.36;
export function separateJaw(g, rig, skeleton) {
  const jaw = rig.jaw;
  const underJaw = skeleton.bones.map((b) => {
    let entry = rig[b.name];
    while (entry && entry !== jaw) entry = rig[entry.parent];
    return entry === jaw;
  });
  const { position, skinWeight, skinIndex } = g.attributes;
  const delta = g.morphAttributes.position.find((a) => a.name === "jawOpen");
  const c = Math.cos(jawAngle),
    s = Math.sin(jawAngle);
  for (let i = 0; i < position.count; i++) {
    let weight = 0;
    for (let j = 0; j < 4; j++)
      if (underJaw[skinIndex.getComponent(i, j)])
        weight += skinWeight.getComponent(i, j);
    if (!weight) continue;
    const dy = delta.getY(i),
      dz = delta.getZ(i);
    // Keep the bone's natural influence outside the authored target.
    const blend = MathUtils.smoothstep(Math.hypot(dy, dz), 0, 0.008);
    const y = position.getY(i) - jaw.origin.y,
      z = position.getZ(i) - jaw.origin.z;
    const a = 1 + weight * (c - 1),
      b = weight * s,
      det = a * a + b * b;
    const localY = (a * (y + dy) + b * (z + dz)) / det - y;
    const localZ = (a * (z + dz) - b * (y + dy)) / det - z;
    delta.setY(i, MathUtils.lerp(dy, localY, blend));
    delta.setZ(i, MathUtils.lerp(dz, localZ, blend));
  }
}

// The inner edges of the vermilion and the left commissure are stable
// MakeHuman landmarks. Scale the field with each character's lip width.
export function lipField(pos, layers) {
  const width = Math.abs(pos[3 * 7187]);
  const scale = width / 0.023;
  const seam = (pos[3 * 474 + 1] + pos[3 * 523 + 1]) / 2;
  const depth = pos[3 * 474 + 2];
  const raise = (layers.upperLipRaise = new Float32Array(pos.length));
  const shade = new Float32Array(pos.length / 3).fill(1);
  const gap = MathUtils.clamp(pos[3 * 474 + 1] - pos[3 * 523 + 1], 0, 0.0016);
  for (let i = 0; i < pos.length; i += 3) {
    const t = Math.abs(pos[i]) / width;
    const y = (pos[i + 1] - seam) / scale;
    const z = (pos[i + 2] - depth) / scale;
    if (t > 1.45 || Math.abs(y) > 0.028 || z < -0.065) continue;
    const behind = -z - 0.008 * t * t;
    const inner = MathUtils.smoothstep(behind, 0.001, 0.01);
    const zone =
      (1 - MathUtils.smoothstep(t, 0.88, 1.35)) *
      (1 - MathUtils.smoothstep(Math.abs(y), 0.011, 0.023));
    shade[i / 3] =
      1 -
      zone *
        (0.95 * inner + 0.4 * (1 - inner) * Math.exp(-((y / 0.0018) ** 2)));
    const horizontal = 1 - MathUtils.smoothstep(t, 0.17, 1.08);
    const front = 1 - MathUtils.smoothstep(behind, 0.002, 0.009);
    // The inside of the upper lip joins the fixed maxilla. In the source
    // target parts of this surface drop below the upper incisors.
    const gum =
      MathUtils.smoothstep(behind, 0.0016, 0.0036) *
      MathUtils.smoothstep(y, 0.0004, 0.003) *
      (1 - MathUtils.smoothstep(y, 0.014, 0.021)) *
      horizontal;
    if (layers.jawOpen[i + 1] < 0) layers.jawOpen[i + 1] *= 1 - gum;
    const upper = 1 - MathUtils.smoothstep(-layers.jawOpen[i + 1], 0.005, 0.02);
    const weight =
      horizontal *
      front *
      (1 - MathUtils.smoothstep(Math.abs(y), 0.005, 0.022));
    // Close the resting seam. Fade out the correction when parting the lips.
    const seal =
      (0.5 - upper) *
      gap *
      weight *
      (1 - MathUtils.smoothstep(Math.abs(y), 0.001, 0.006));
    pos[i + 1] += seal;
    layers.jawOpen[i + 1] -= seal;
    raise[i + 1] = 0.007 * scale * weight * upper;
    raise[i + 2] = 0.0013 * scale * weight * upper;
  }
  return shade;
}

// Bake the falloff into vertex colours so the GLB and Cycles retain it.
// Reference the leading tooth of each arch independently.
export function oralColors(g, label, skeleton) {
  const { position, skinIndex } = g.attributes;
  const tongue = label === "Tongue";
  const arch = (i) =>
    tongue ? "tongue" : skeleton.bones[skinIndex.getX(i)].name;
  const front = {};
  for (let i = 0; i < position.count; i++) {
    const k = arch(i);
    front[k] = Math.max(front[k] ?? -Infinity, position.getZ(i));
  }
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const d = front[arch(i)] - position.getZ(i);
    const light = tongue
      ? 0.022 + 0.31 * Math.exp(-d / 0.012)
      : 0.04 + 0.96 * Math.exp(-d / 0.011);
    colors.fill(light, 3 * i, 3 * i + 3);
  }
  return colors;
}
