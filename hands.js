import { Vector3, Quaternion, MathUtils } from "three";

// Build the hand frame from each sculpt. The normal points into the palm
// and the transverse direction points towards the index on both hands.
export function palmFrame(rig, side) {
  const origin = rig["wrist." + side].origin;
  const base = (i) => rig["finger" + i + "-1." + side].origin;
  const forward = base(3).clone().sub(origin);
  const length = forward.length();
  forward.normalize();
  const inward = forward
    .clone()
    .cross(base(2).clone().sub(base(5)))
    .normalize()
    .multiplyScalar(side === "L" ? 1 : -1);
  const across = inward
    .clone()
    .cross(forward)
    .multiplyScalar(side === "L" ? 1 : -1);
  return { origin, forward, inward, across, length, base };
}

export function handSolver(rig, side) {
  const { forward, inward, across } = palmFrame(rig, side);
  const direction = (f, x, n) =>
    forward
      .clone()
      .multiplyScalar(f)
      .addScaledVector(across, x)
      .addScaledVector(inward, n)
      .normalize();
  const joints = [];
  for (let digit = 1; digit <= 5; digit++) {
    const parent = new Quaternion();
    for (let joint = 1; joint <= 3; joint++) {
      const name = "finger" + digit + "-" + joint + "." + side;
      const rest = new Vector3(0, 1, 0).applyQuaternion(rig[name].rot);
      // Cumulative MCP, PIP and DIP flexion. Leave room for the finger pads.
      const a = MathUtils.degToRad([78, 166, 218][joint - 1] + (digit - 3) * 2);
      const target =
        digit === 1
          ? direction(
              ...[
                [10, 14, 30],
                [31, -10, 26],
                [20, -23, 3],
              ][joint - 1],
            )
          : direction(Math.cos(a), (digit - 3) * 0.016, Math.sin(a));
      // Remove inherited swing before solving each successive phalanx.
      const q = new Quaternion().setFromUnitVectors(
        rest,
        target.applyQuaternion(parent.clone().invert()),
      );
      parent.multiply(q);
      joints.push({ name, digit, joint, q });
    }
  }
  const swing = new Quaternion(),
    fan = new Quaternion();
  return (grip, spread, thumb, rotate) => {
    const close = grip / 100;
    for (const { name, digit, joint, q } of joints) {
      const t =
        digit === 1
          ? MathUtils.clamp(
              MathUtils.smoothstep(close, 0.63, 1) + thumb * 0.01,
              0,
              1,
            )
          : close +
            close *
              (1 - close) *
              ((digit - 3) * 0.11 + [0, 0.24, -0.16][joint - 1]);
      swing.identity().slerp(q, t);
      if (joint === 1 && digit !== 1) {
        fan.setFromAxisAngle(
          inward,
          (side === "L" ? 1 : -1) *
            (3.1 - digit) *
            spread *
            0.0016 *
            (1 - close),
        );
        swing.premultiply(fan);
      }
      rotate(name, swing);
    }
  };
}
