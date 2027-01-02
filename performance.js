import { shoulderSolver } from "./shoulder.js";
import { handSolver } from "./hands.js";
import { jawAngle } from "./mouth.js";
import { contactSolver, tailSolver } from "./dynamics.js";
import { angles, muscleSolver } from "./muscle.js";
import * as T from "three";

export const defaults = {
  upperArch: 0,
  lowerArc: 0,
  lidPeak: 0,
  blinkLeft: 0,
  blinkRight: 0,
  smile: 0,
  cornerL: 0,
  cornerR: 0,
  browsOuterL: 0,
  browsOuterR: 0,
  cheekRaise: 0,
  folds: 65,
  frown: 0,
  pucker: 0,
  jawOpen: 0,
  upperLipRaise: 0,
  browsUp: 0,
  browsDown: 0,
  squint: 0,
  wide: 0,
  sneer: 0,
  lipPress: 0,
  gazeX: 0,
  gazeY: 0,
  pupil: 37,
  limbus: 48,
  lidFollow: 68,
  stride: 0,
  knee: 0,
  grip: 0,
  spread: 0,
  thumb: 0,
  shoulderLift: 85,
  knuckles: 80,
  motion: "Idle",
  secondary: 70,
  effort: 12,
  jointVolume: 100,
  glide: 64,
  response: 88,
  fibres: 65,
  strandSheen: 64,
  hairline: 64,
  hairSoftness: 65,
  sway: 72,
  contact: 100,
  volume: 62,
  flyaways: 12,
  stubble: 0,
  beard: 0,
  moustache: 0,
  beardLength: 30,
  beardTint: "#38251e",
  freckles: 0,
  pores: 55,
  diffusion: 56,
  translucency: 62,
  perfusion: 34,
  surfaceQuality: "standard",
  skinMesh: "base",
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
    ["lidFollow", "Lid follow", 0, 100],
  ],
  [
    "Mouth",
    ["smile", "Smile", 0, 100],
    ["cornerL", "Left corner · AU12", 0, 100],
    ["cornerR", "Right corner · AU12", 0, 100],
    ["cheekRaise", "Cheek raise · AU6", 0, 100],
    ["frown", "Frown", 0, 100],
    ["jawOpen", "Open jaw", 0, 100],
    ["upperLipRaise", "Upper lip · AU10", 0, 100],
    ["pucker", "Pucker", 0, 100],
    ["lipPress", "Lip press", 0, 100],
  ],
  [
    "Brow & nose",
    ["browsUp", "Raise brows", 0, 100],
    ["browsOuterL", "Left outer brow · AU2", 0, 100],
    ["browsOuterR", "Right outer brow · AU2", 0, 100],
    ["folds", "Expression lines", 0, 100],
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
export function garment(g, rig, coat) {
  if (!coat) return;
  const a = g.attributes.position;
  const hem = new Float32Array(a.count * 3);
  const hips = rig["upperleg01.L"].origin;
  for (let i = 0; i < a.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(a, i);
    if (Math.abs(v.x) > 0.235) continue;
    const factor = Math.exp(-(((v.y - hips.y + 0.03) / 0.105) ** 2));
    hem[3 * i + 2] = 0.025 * factor;
    hem[3 * i] = 0.008 * factor * Math.sign(v.x);
  }
  g.morphAttributes.position.push(attribute("Hem", hem));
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
// Faster closing phase followed by a slower, smooth release.
function blinkPulse(dt) {
  return (
    1 - T.MathUtils.smoothstep(Math.abs(dt), 0.013, dt < 0 ? 0.084 : 0.149)
  );
}
export function performer(group, rig, p, wasm, curves) {
  const legs = { L: legSolver(rig, ".L"), R: legSolver(rig, ".R") };
  const shoulders = {
    L: shoulderSolver(rig, "L"),
    R: shoulderSolver(rig, "R"),
  };
  const hands = { L: handSolver(rig, "L"), R: handSolver(rig, "R") };
  const solve = muscleSolver(wasm, legs, rig, curves);
  const tail = tailSolver();
  const contacts = contactSolver(group, rig, p);
  const morphs = group.children.filter((x) => x.morphTargetInfluences?.length);
  const animated = new Set();
  const springs = {
    Curl: spring((t) => 0.5 - 0.14 * Math.cos((t * Math.PI) / 2)),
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
      ? Math.max(0, blinkPulse(t - 1.42), blinkPulse(t - 3.63))
      : 0;
    const values = { ...settings };
    tail(settings, running ? t : null, values);
    for (const side of ["Left", "Right"])
      values["blink" + side] = Math.max(settings["blink" + side], blink * 100);
    const follow = (settings.gazeY * settings.lidFollow) / 100;
    for (const side of ["Left", "Right"]) {
      const key = "blink" + side;
      values[key] += Math.max(0, -follow) * 0.24 * (1 - values[key] / 100);
    }
    const open = 1 - Math.max(values.blinkLeft, values.blinkRight) / 100;
    values.wide =
      Math.min(100, settings.wide + Math.max(0, follow) * 0.42) * open;
    values.squint *= open;
    values.Hem = running
      ? (springs[settings.motion](t) - 0.5) * settings.secondary
      : 0;
    values.smile = Math.min(
      100,
      settings.smile + (wave ? 35 * Math.sin(phase / 2) ** 2 : 0),
    );
    for (const side of ["L", "R"]) {
      values["corner" + side] *= 1 - values.smile / 100;
      values["browsOuter" + side] *= 1 - values.browsUp / 100;
    }
    values.cheekRaise = Math.min(
      100,
      settings.cheekRaise + 0.36 * values.smile,
    );
    values.upperLipRaise =
      Math.min(
        100,
        settings.upperLipRaise + 0.58 * values.smile + 0.49 * settings.jawOpen,
      ) *
      (1 - settings.lipPress / 100);
    const ageGain = 0.35 + 0.65 * T.MathUtils.smoothstep(settings.age, 20, 68);
    const lines = settings.folds * 0.01 * ageGain;
    for (const side of ["L", "R"])
      values["smileFold" + side] =
        lines *
        Math.min(
          100,
          values.smile +
            values["corner" + side] +
            0.22 * values.upperLipRaise +
            0.18 * values.sneer,
        );
    values.crowFeet =
      lines *
      Math.min(
        100,
        values.squint + 0.8 * values.cheekRaise + 0.25 * values.smile,
      );
    values.foreheadFold =
      lines *
      (values.browsUp + 0.35 * (values.browsOuterL + values.browsOuterR));
    function rotate(name, x, y, z, axis) {
      animated.add(name);
      const { bone, rest, parent } = rig[name],
        up = rig[parent].rot;
      bone.quaternion
        .copy(up)
        .invert()
        .multiply(
          x?.isQuaternion
            ? x
            : axis
              ? new T.Quaternion().setFromAxisAngle(axis, x)
              : new T.Quaternion().setFromEuler(new T.Euler(x, y, z)),
        )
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
    rotate("jaw", (settings.jawOpen * jawAngle) / 100, 0, 0);
    for (const s of [-1, 1]) {
      const side = s === 1 ? "L" : "R",
        suffix = "." + side;
      const { greeting, swing, hip, knee, flex, roll, grip } = angles(
        settings,
        s,
        running ? t : null,
        legs[side],
      );
      solve(settings, s, running ? t : null, values);
      const curling = running && settings.motion === "Curl";
      values["Elbow" + side] = curling
        ? settings.jointVolume * curves["Curl" + side](flex)
        : settings.jointVolume *
          Math.min(
            1,
            curves["Elbow" + side](flex) + curves["Roll" + side](roll),
          );
      values["Knee" + side] =
        settings.jointVolume * curves["Knee" + side](knee);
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

      const raised = shoulders[side](
        swing * 0.35 - 0.34 * greeting,
        -s * arm - greeting * 1.35,
        settings.shoulderLift,
        rotate,
      );
      values["Deltoid" + side] =
        settings.response *
        Math.min(
          1,
          raised * 0.78 +
            settings.effort * 0.003 +
            values["Biceps" + side] * 0.0018,
        );
      values["Knuckles" + side] = settings.knuckles * grip * 0.01;
      rotate(
        "lowerarm01" + suffix,
        curling ? flex : -flex,
        0,
        -roll,
        curling ? curves["Axis" + side] : null,
      );
      rotate("wrist" + suffix, 0, 0, greeting * 0.22 * Math.cos(phase * 8));

      hands[side](grip, settings.spread, settings.thumb, rotate);
    }
    for (const mesh of morphs)
      for (const [k, i] of Object.entries(mesh.morphTargetDictionary))
        mesh.morphTargetInfluences[i] = (values[k] || 0) / 100;
    group.updateMatrixWorld(true);
    contacts(settings);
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
// Split the existing bilateral action fields across the sagittal plane.
// New keys supplement the original symmetric keys for old clips and rigs.
export function expressionDetails(layers, pos, rig) {
  const eye = rig["eye.L"].origin;
  const gain = eye.x / 0.031;
  for (const [key, base] of [
    ["corner", "smile"],
    ["browsOuter", "browsUp"],
  ]) {
    for (const sign of [-1, 1]) {
      const delta = (layers[key + (sign > 0 ? "L" : "R")] = new Float32Array(
        pos.length,
      ));
      for (let i = 0; i < pos.length; i += 3) {
        const w = T.MathUtils.smoothstep(
          (sign * pos[i]) / gain,
          key === "corner" ? -0.006 : 0.015,
          key === "corner" ? 0.014 : 0.036,
        );
        for (let j = 0; j < 3; j++) delta[i + j] = layers[base][i + j] * w;
      }
    }
  }
  const mouthY = pos[474 * 3 + 1];
  const mouthWidth = Math.abs(pos[7187 * 3]);
  const noseY = pos[317 * 3 + 1];
  const smileL = (layers.smileFoldL = new Float32Array(pos.length));
  const smileR = (layers.smileFoldR = new Float32Array(pos.length));
  const cheek = (layers.cheekRaise = new Float32Array(pos.length));
  const crease = (layers.crowFeet = new Float32Array(pos.length));
  const forehead = (layers.foreheadFold = new Float32Array(pos.length));
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]) / gain,
      y = (pos[i + 1] - eye.y) / gain,
      z = (pos[i + 2] - eye.z) / gain;
    const t = (noseY - pos[i + 1]) / Math.max(0.01, noseY - mouthY);
    if (t > -0.3 && t < 1.6 && z > -0.003) {
      const offset =
        Math.abs(pos[i]) / mouthWidth - (0.64 + 0.78 * t - 0.28 * t * t);
      const bank = Math.exp(-(((offset - 0.17) / 0.21) ** 2));
      const valley = Math.exp(-((offset / 0.115) ** 2));
      const falloff =
        Math.exp(-(((t - 0.57) / 0.64) ** 4)) *
        T.MathUtils.smoothstep(z, -0.003, 0.009);
      const fold = pos[i] > 0 ? smileL : smileR;
      fold[i + 2] = gain * 0.0011 * falloff * (0.62 * bank - valley);
    }
    if (y < -0.065 || y > 0.09 || x > 0.075 || z < -0.018) continue;
    const front = T.MathUtils.smoothstep(z, -0.018, 0.006);
    const mask =
      Math.exp(-(((x - 0.037) / 0.019) ** 2 + ((y + 0.022) / 0.014) ** 2)) *
      front;
    cheek[i + 1] = 0.0036 * gain * mask;
    cheek[i + 2] = 0.0018 * gain * mask;
    const fan =
      Math.exp(-(((x - 0.05) / 0.008) ** 2 + (y / 0.01) ** 2)) * front;
    crease[i + 2] = 0.00082 * gain * fan * Math.sin(690 * y + 240 * x);
    const brow =
      Math.exp(-((x / 0.042) ** 4 + ((y - 0.039) / 0.016) ** 2)) * front;
    forehead[i + 2] = 0.00095 * gain * brow * Math.sin(472 * (y + 6 * x * x));
  }
}
