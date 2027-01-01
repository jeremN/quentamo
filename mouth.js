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
