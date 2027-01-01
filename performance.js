import * as T from "three";

export const defaults = {
  blinkLeft: 0,
  blinkRight: 0,
  smile: 0,
  frown: 0,
  pucker: 0,
  jawOpen: 0,
  browsUp: 0,
  browsDown: 0,
  squint: 0,
  wide: 0,
  sneer: 0,
  lipPress: 0,
  gazeX: 0,
  gazeY: 0,
  stride: 0,
  knee: 0,
  grip: 0,
  motion: "Idle",
  secondary: 70,
  pores: 55,
  gloss: 38,
  flush: 40,
};
export const expressionRows = [
  [
    "Eyes",
    ["blinkLeft", "Left blink", 0, 100],
    ["blinkRight", "Right blink", 0, 100],
    ["squint", "Squint", 0, 100],
    ["wide", "Eyes wide", 0, 100],
    ["gazeX", "Look across"],
    ["gazeY", "Look up"],
  ],
  [
    "Mouth",
    ["smile", "Smile", 0, 100],
    ["frown", "Frown", 0, 100],
    ["jawOpen", "Open jaw", 0, 100],
    ["pucker", "Pucker", 0, 100],
    ["lipPress", "Lip press", 0, 100],
  ],
  [
    "Brow & nose",
    ["browsUp", "Raise brows", 0, 100],
    ["browsDown", "Lower brows", 0, 100],
    ["sneer", "Sneer", 0, 100],
  ],
];
export function faceLayers(data, p, count, factor) {
  const layers = {};
  const u = p.form / 100;
  for (const [family, gain] of [
    ["caucasian", 1 - Math.abs(u)],
    ["asian", Math.max(0, -u)],
    ["african", Math.max(0, u)],
  ]) {
    if (!gain) continue;
    for (const [name, rows] of Object.entries(data[family])) {
      const a = (layers[name] ??= new Float32Array(count * 3));
      const weight =
        factor *
        gain *
        0.1 *
        (name.startsWith("blink") ? 1 + (p.eyes + p.style * 0.55) * 0.002 : 1);
      for (const [v, x, y, z] of rows) {
        a[v * 3] += x * weight;
        a[v * 3 + 1] += y * weight;
        a[v * 3 + 2] += z * weight;
      }
    }
  }
  return layers;
}
function attribute(name, array) {
  const a = new T.BufferAttribute(array, 3);
  a.name = name;
  return a;
}
export function attachFace(g, part, layers, label) {
  const targets = [];
  for (const [name, delta] of Object.entries(layers)) {
    if (label === "Brows" && !name.startsWith("brows")) continue;
    if (
      label === "Lashes" &&
      !["blinkLeft", "blinkRight", "wide", "squint"].includes(name)
    )
      continue;
    const out = new Float32Array(part.src.length * 3);
    for (let i = 0; i < part.src.length; i++) {
      const v = part.src[i],
        r = part.ref[v];
      for (let j = 0; j < 3; j++)
        out[3 * i + j] = r
          ? r[3] * delta[3 * r[0] + j] +
            r[4] * delta[3 * r[1] + j] +
            r[5] * delta[3 * r[2] + j]
          : delta[3 * v + j];
    }
    if (out.some((x) => x !== 0)) targets.push(attribute(name, out));
  }
  if (targets.length) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = targets;
  }
}
// Rest-space corrective shapes follow the elbow and the jacket's free edge.
export function garment(g, rig, coat) {
  const a = g.attributes.position;
  const hem = new Float32Array(a.count * 3);
  const hips = rig["upperleg01.L"].origin;
  const flex = [];
  for (const side of ["L", "R"]) {
    const shoulder = rig["upperarm01." + side].origin,
      elbow = rig["lowerarm01." + side].origin;
    const segment = elbow.clone().sub(shoulder),
      out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(a, i);
      const t = v.clone().sub(shoulder).dot(segment) / segment.lengthSq();
      const radial = v.clone().sub(shoulder).addScaledVector(segment, -t);
      if (t > 0 && t < 1 && radial.length() < 0.105 && radial.z > 0) {
        const bulge = 0.012 * Math.sin(Math.PI * t) ** 2 * radial.normalize().z;
        radial.multiplyScalar(bulge).toArray(out, 3 * i);
      }
      if (coat && Math.abs(v.x) < 0.235) {
        const factor = Math.exp(-(((v.y - hips.y + 0.03) / 0.105) ** 2));
        hem[3 * i + 2] = 0.025 * factor;
        hem[3 * i] = 0.008 * factor * Math.sign(v.x);
      }
    }
    flex.push(attribute("Flex" + side, out));
  }
  if (coat) flex.push(attribute("Hem", hem));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = flex;
}
// Simulate a damped spring over several cycles and keep the last settled loop.
function spring(drive) {
  let x = 0.5,
    v = 0;
  const values = [];
  for (let i = -480; i <= 240; i++) {
    const target = drive(i / 60);
    v += ((target - x) * 90 - 11 * v) / 60;
    x += v / 60;
    if (i >= 0) values.push(T.MathUtils.clamp(x, 0, 1));
  }
  return (t) => values[Math.round(t * 60) % 240];
}
// Analytic two-link solution in the sagittal plane, using the edited rest lengths.
function legSolver(rig, suffix) {
  const a = rig["upperleg01" + suffix].origin,
    b = rig["lowerleg01" + suffix].origin,
    c = rig["foot" + suffix].origin;
  const l1 = Math.hypot(a.y - b.y, a.z - b.z),
    l2 = Math.hypot(b.y - c.y, b.z - c.z);
  const upper = Math.atan2(a.z - b.z, a.y - b.y),
    lower = Math.atan2(b.z - c.z, b.y - c.y);
  return (swing, lift, drop) => {
    const down = a.y - c.y - drop - lift,
      back = a.z - c.z - swing;
    const angle = Math.acos(
      T.MathUtils.clamp(
        (down * down + back * back - l1 * l1 - l2 * l2) / (2 * l1 * l2),
        -1,
        1,
      ),
    );
    const thigh =
      Math.atan2(back, down) -
      Math.atan2(l2 * Math.sin(angle), l1 + l2 * Math.cos(angle));
    return [thigh - upper, angle + upper - lower];
  };
}
export function performer(group, rig, p) {
  const legs = { L: legSolver(rig, ".L"), R: legSolver(rig, ".R") };
  const morphs = group.children.filter((x) => x.morphTargetInfluences?.length);
  const animated = new Set();
  const springs = {
    Idle: spring((t) => 0.5 + 0.11 * Math.sin((t * Math.PI) / 2)),
    Walk: spring((t) => 0.5 + 0.42 * Math.cos(t * Math.PI * 4)),
    Wave: spring((t) => 0.5 + 0.28 * Math.sin(t * Math.PI * 2)),
  };
  const root = rig.root.bone,
    home = root.position.clone();
  function pose(settings, time = null) {
    const running = time !== null,
      t = running ? time % 4 : 0;
    const phase = (t * Math.PI) / 2,
      breath = Math.sin(phase);
    const walk = running && settings.motion === "Walk",
      wave = running && settings.motion === "Wave";
    const step = walk ? Math.sin(phase * 4) : 0;
    const blink = running
      ? Math.max(
          0,
          1 - Math.abs(t - 1.42) / 0.1,
          1 - Math.abs(t - 3.63) / 0.095,
        )
      : 0;
    const values = { ...settings };
    for (const side of ["Left", "Right"])
      values["blink" + side] = Math.max(settings["blink" + side], blink * 100);
    values.Hem = running
      ? (springs[settings.motion](t) - 0.5) * settings.secondary
      : 0;
    values.smile = Math.min(
      100,
      settings.smile + (wave ? 35 * Math.sin(phase / 2) ** 2 : 0),
    );
    function rotate(name, x, y, z) {
      animated.add(name);
      const { bone, rest, parent } = rig[name],
        up = rig[parent].rot;
      bone.quaternion
        .copy(up)
        .invert()
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z)))
        .multiply(up)
        .multiply(rest);
    }
    root.position.copy(home);
    const scale = settings.height / 180;
    const drop = (0.012 + 0.033 * step ** 2) * scale;
    if (walk) root.position.y -= drop;
    rotate(
      "neck03",
      settings.nod * 0.01,
      settings.turn * 0.012 + breath * 0.105,
      settings.tilt * 0.01,
    );
    rotate("spine02", breath * 0.024, settings.twist * 0.009 + step * 0.085, 0);
    rotate("jaw", settings.jawOpen * 0.0028, 0, 0);
    for (const s of [-1, 1]) {
      const side = s === 1 ? "L" : "R",
        suffix = "." + side;
      const greeting =
        wave && s === -1
          ? Math.sin((Math.PI * Math.min(1, t / 0.72, (4 - t) / 0.72)) / 2) ** 2
          : 0;
      const swing = s * step;
      const lift = 0.093 * scale * Math.max(0, s * Math.cos(phase * 4)) ** 2;
      const [hip, knee] = walk
        ? legs[side](swing * 0.212 * scale, lift, drop)
        : [settings.stride * 0.005 * s, settings.knee * 0.01];
      rotate("upperleg01" + suffix, hip, 0, 0);
      rotate("lowerleg01" + suffix, knee, 0, 0);
      rotate("foot" + suffix, -hip - knee, 0, 0);
      rotate(
        "eye" + suffix,
        -settings.gazeY * 0.004,
        settings.gazeX * 0.005 + breath * 0.035,
        0,
      );
      const arm = settings.arms * 0.01 + (walk ? 0.125 : 0);
      const bend = settings.bend * 0.014 + (walk ? 0.13 * (1 + swing) : 0);
      rotate(
        "upperarm01" + suffix,
        swing * 0.35 - 0.34 * greeting,
        0,
        -s * arm - greeting * 1.35,
      );
      rotate(
        "lowerarm01" + suffix,
        -bend * (1 - greeting),
        0,
        -greeting * (1.17 + 0.27 * Math.sin(phase * 8)),
      );
      rotate("wrist" + suffix, 0, 0, greeting * 0.22 * Math.cos(phase * 8));
      values["Flex" + side] = Math.min(100, (bend + greeting) * 63);
      for (let finger = 2; finger <= 5; finger++)
        for (let joint = 1; joint <= 3; joint++)
          rotate(
            "finger" + finger + "-" + joint + suffix,
            0,
            0,
            -s * settings.grip * 0.01,
          );
    }
    for (const mesh of morphs)
      for (const [k, i] of Object.entries(mesh.morphTargetDictionary))
        mesh.morphTargetInfluences[i] = (values[k] || 0) / 100;
    group.updateMatrixWorld(true);
  }
  function clip(reel = false) {
    pose(p, 0);
    const duration = reel ? 12 : 4;
    const times = Array.from({ length: duration * 30 + 1 }, (_, i) => i / 30);
    const channels = [...animated].map((k) => [
      rig[k].bone,
      "quaternion",
      T.QuaternionKeyframeTrack,
    ]);
    channels.push([root, "position", T.VectorKeyframeTrack]);
    for (const obj of morphs)
      channels.push([obj, "morphTargetInfluences", T.NumberKeyframeTrack]);
    const data = channels.map(() => []);
    for (const t of times) {
      const motion = reel
        ? ["Idle", "Wave", "Walk"][Math.min(2, Math.floor(t / 4))]
        : p.motion;
      pose({ ...p, motion }, t);
      // Crossfade the start and end of the walk through the matching idle pose.
      if (reel && motion === "Walk" && (t < 8.4 || t > 11.6)) {
        const weight = T.MathUtils.smoothstep(Math.min(t - 8, 12 - t), 0, 0.4);
        const walk = channels.map(([o, k]) =>
          k === "morphTargetInfluences" ? o[k].slice() : o[k].clone(),
        );
        pose({ ...p, motion: "Idle" }, t);
        channels.forEach(([o, k], i) => {
          if (k === "morphTargetInfluences")
            o[k].forEach(
              (v, j) => (o[k][j] = T.MathUtils.lerp(v, walk[i][j], weight)),
            );
          else if (k === "quaternion") o[k].slerp(walk[i], weight);
          else o[k].lerp(walk[i], weight);
        });
      }
      channels.forEach(([o, k], i) =>
        data[i].push(
          ...(k === "morphTargetInfluences" ? o[k] : o[k].toArray()),
        ),
      );
    }
    const tracks = channels.map(
      ([o, k, Track], i) => new Track(o.uuid + "." + k, times, data[i]),
    );
    return new T.AnimationClip(reel ? "Showcase" : p.motion, duration, tracks);
  }
  return {
    pose,
    clip,
    reset() {
      pose(p);
      root.position.copy(home);
      for (const { bone, rest } of Object.values(rig))
        bone.quaternion.copy(rest);
    },
  };
}
