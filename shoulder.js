import { Vector3, Quaternion, MathUtils, Euler, BufferAttribute } from "three";

// Share elevation with the clavicle without changing the requested humerus
// direction. The shoulder centre moves with the clavicle in the parent frame.
export function shoulderSolver(rig, side) {
  const suffix = "." + side,
    sign = side === "L" ? 1 : -1;
  const rest = rig["lowerarm01" + suffix].origin
    .clone()
    .sub(rig["upperarm01" + suffix].origin)
    .normalize();
  const desired = new Quaternion(),
    lift = new Quaternion(),
    axis = new Vector3(),
    angles = new Euler();
  return (swing, raise, amount, rotate) => {
    desired.setFromEuler(angles.set(swing, 0, raise));
    axis.copy(rest).applyQuaternion(desired);
    const elevation =
      Math.asin(MathUtils.clamp(axis.y, -1, 1)) - Math.asin(rest.y);
    const fraction = MathUtils.smoothstep(elevation, 0, 1.35);
    const roll = sign * 0.29 * fraction * amount * 0.01;
    lift.setFromAxisAngle(axis.set(0, 0, 1), roll);
    rotate("clavicle" + suffix, lift);
    rotate("upperarm01" + suffix, desired.premultiply(lift.invert()));
    return MathUtils.smoothstep(elevation, -0.32, 1.12);
  };
}

export function deltoidShapes(g, rig, skeleton, cloth) {
  const { position, skinWeight, skinIndex } = g.attributes;
  for (const side of ["L", "R"]) {
    const suffix = "." + side;
    const start = rig["upperarm01" + suffix].origin;
    const axis = rig["lowerarm01" + suffix].origin.clone().sub(start);
    const length = axis.length();
    axis.normalize();
    const valid = skeleton.bones.map((b) =>
      ["upperarm01", "upperarm02", "shoulder01", "clavicle"].some(
        (k) => b.name === k + suffix,
      ),
    );
    const output = new Float32Array(position.count * 3),
      v = new Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).sub(start).divideScalar(length);
      if (v.lengthSq() > 0.42) continue;
      let weight = 0;
      for (let k = 0; k < 4; k++)
        if (valid[skinIndex.getComponent(i, k)])
          weight += skinWeight.getComponent(i, k);
      if (weight === 0) continue;
      const t = v.dot(axis);
      v.addScaledVector(axis, -t);
      const lateral = MathUtils.smoothstep(
        (side === "L" ? 1 : -1) * v.x,
        0,
        0.15,
      );
      const belly =
        Math.exp(-(((t - 0.16) / 0.23) ** 2)) *
        (1 - MathUtils.smoothstep(t, 0.34, 0.51)) *
        MathUtils.smoothstep(t, -0.28, -0.06);
      v.normalize()
        .multiplyScalar(
          weight * length * 0.032 * lateral * belly * (cloth ? 1.06 : 1),
        )
        .toArray(output, 3 * i);
    }
    const attr = new BufferAttribute(output, 3);
    attr.name = "Deltoid" + side;
    g.morphAttributes.position.push(attr);
  }
}
