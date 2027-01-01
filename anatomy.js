export const facialAnatomy = [
  "Landmarks",
  ["eyeSpacing", "Eye spacing", -75, 75],
  ["canthus", "Outer eye tilt", -65, 65],
  ["lid", "Under-eye volume", -55, 75],
  ["temple", "Temple width", -60, 60],
  ["nasalDorsum", "Nasal ridge", -70, 70],
  ["nostrils", "Nostril width", -65, 65],
  ["projection", "Chin projection", -55, 55],
  ["earSize", "Ear size", -55, 55],
];
export const bodyAnatomy = [
  [
    "Torso",
    ["clavicles", "Shoulder span", -75, 75],
    ["hips", "Pelvis width", -70, 70],
    ["neckLength", "Neck length", -55, 55],
    ["neckWidth", "Neck girth", -65, 65],
  ],
  [
    "Limbs",
    ["armLength", "Upper arm", -60, 60],
    ["forearm", "Forearm", -60, 60],
    ["hands", "Hand size", -55, 55],
    ["thighLength", "Thigh length", -60, 60],
    ["shin", "Shin length", -60, 60],
    ["feet", "Foot size", -55, 55],
  ],
];
const controls = [facialAnatomy, ...bodyAnatomy].flatMap((section) =>
  section.slice(1),
);
export const neutral = Object.fromEntries(controls.map(([key]) => [key, 0]));
export function registerAnatomy(wasm, layers, n, packed) {
  for (const [key, rows] of Object.entries(packed)) {
    const pointer = wasm.add_layer(n),
      values = new Float32Array(wasm.memory.buffer, pointer, n);
    for (const [id, x, y, z] of rows) {
      values[3 * id] += x * 0.001;
      values[3 * id + 1] += y * 0.001;
      values[3 * id + 2] += z * 0.001;
    }
    layers.push(key);
  }
}
export function anatomyGains(p, gains) {
  // Longer limbs account for part of stature variation. Finish with isotropic scaling.
  const stature = (p.height - (165 + p.frame * 0.12)) / 30;
  const offsets = {
    thighLength: 25,
    shin: 21,
    forearm: 9,
    armLength: 10,
    neckLength: 5,
  };
  for (const [key] of controls) {
    const value = p[key] + stature * (offsets[key] || 0);
    gains[key + (value < 0 ? "N" : "P")] = Math.min(0.9, Math.abs(value) / 100);
  }
}
export function measurements(rig) {
  const distance = (a, b) => rig[a].origin.distanceTo(rig[b].origin);
  const chain = (a, b, c) => distance(a, b) + distance(b, c);
  const cm = (x) => (x * 100).toFixed(1) + " cm";
  return {
    "Eye centres": Math.round(distance("eye.R", "eye.L") * 1000) + " mm",
    "Shoulder joints": cm(distance("upperarm01.L", "upperarm01.R")),
    "Shoulder to wrist": cm(chain("upperarm01.L", "lowerarm01.L", "wrist.L")),
    "Hip to ankle": cm(chain("upperleg01.L", "lowerleg01.L", "foot.L")),
  };
}
