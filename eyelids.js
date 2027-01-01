import { MathUtils as M } from "three";

// MakeHuman base mesh indices before UV splitting, from tear duct to temple.
const upper = [63, 60, 57, 54, 1, 0, 6, 9, 12];
const lower = [72, 53, 50, 47, 44, 41, 36, 33, 15];

function sample(pos, offset, row, x) {
  for (let n = 1; n < row.length; n++) {
    const a = 3 * (offset + row[n - 1]),
      b = 3 * (offset + row[n]);
    const start = Math.abs(pos[a]),
      end = Math.abs(pos[b]);
    if (x > end && n < row.length - 1) continue;
    const t = M.clamp((x - start) / Math.max(1e-6, end - start), 0, 1);
    return M.lerp(pos[a + 1], pos[b + 1], t);
  }
}

// Sculpt only skin and lash anchors. Keep the globe, its pivot and its shell
// independent, even when they reference the same source vertices.
export function shapeLids(pos, layers, p, rig) {
  if (!p.upperArch && !p.lowerArc && !p.lidPeak) return pos;
  const out = pos.slice();
  for (const [side, offset, suffix] of [
    ["Right", 0, "R"],
    ["Left", 6784, "L"],
  ]) {
    const center = rig["eye." + suffix].origin;
    const blink = layers["blink" + side];
    const inside = Math.abs(pos[3 * (offset + upper[0])]);
    const span = Math.abs(pos[3 * (offset + upper.at(-1))]) - inside;
    if (span <= 0) continue;
    const scale = span / 0.027;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] * center.x <= 0) continue;
      const x = Math.abs(pos[i]),
        t = (x - inside) / span;
      const y = pos[i + 1],
        z = pos[i + 2] - center.z;
      if (t <= 0 || t >= 1 || Math.abs(y - center.y) > 0.023 * scale || z <= 0)
        continue;
      const top = sample(pos, offset, upper, x),
        bottom = sample(pos, offset, lower, x);
      const gap = top - bottom;
      if (gap <= 0) continue;
      const mid = (top + bottom) / 2;
      const high = y > mid;
      const d = Math.abs(y - (high ? top : bottom));
      const weight =
        (1 - M.smoothstep(d / scale, 0.001, high ? 0.01 : 0.008)) *
        M.smoothstep(z / scale, 0.006, 0.013) *
        Math.sin(Math.PI * t);
      const amount = high
        ? 0.002 * p.upperArch + 0.0016 * p.lidPeak * (2 * t - 1)
        : -0.0014 * p.lowerArc;
      const dy = M.clamp(
        (amount * scale * weight) / 100,
        -gap * 0.28,
        gap * 0.28,
      );
      if (!dy) continue;
      // Preserve the local sagittal radius as the rim slides on the globe.
      const dz = Math.sqrt(Math.max(0, z * z - dy * (2 * (y - mid) + dy))) - z;
      out[i + 1] += dy;
      out[i + 2] += dz;
      // At full blink the custom open shape must disappear exactly.
      for (const j of [i + 1, i + 2]) blink[j] -= out[j] - pos[j];
    }
  }
  return out;
}
