import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
const V = T.Vector3,
  Q = T.Quaternion;
async function unzip(name) {
  const r = await fetch("./" + name + ".gz");
  if (r.headers.get("content-encoding") === "gzip") return r;
  return new Response(r.body.pipeThrough(new DecompressionStream("gzip")));
}
const loader = new T.TextureLoader(),
  cache = new Map();
function load(file) {
  if (!cache.has(file))
    cache.set(
      file,
      loader.loadAsync("./" + file).then((t) => {
        t.colorSpace = file.endsWith("_normal.jpg")
          ? T.NoColorSpace
          : T.SRGBColorSpace;
        t.name = file;
        t.anisotropy = 4;
        return t;
      }),
    );
  return cache.get(file);
}
export async function initialize() {
  const [db, bytes, mod] = await Promise.all([
    unzip("mesh").then((r) => r.json()),
    unzip("shapes").then((r) => r.arrayBuffer()),
    WebAssembly.instantiateStreaming(fetch("./atelier.wasm")),
  ]);
  const wasm = mod.instance.exports,
    n = db.count * 3;
  db.layers.forEach((key, i) => {
    const ptr = wasm.add_layer(n);
    new Float32Array(wasm.memory.buffer, ptr, n).set(
      new Float32Array(bytes, i * n * 4, n),
    );
  });
  function sculpt(p) {
    const gains = { base: 1 };
    const style = p.style / 100;
    for (const [sex, f] of [
      ["male", p.frame / 100],
      ["female", 1 - p.frame / 100],
    ]) {
      for (const [age, a] of [
        ["young", 1 - p.age / 100],
        ["old", p.age / 100],
      ]) {
        const u = p.form / 100;
        for (const [group, k] of [
          ["african", Math.max(0, u)],
          ["asian", Math.max(0, -u)],
          ["caucasian", 1 - Math.abs(u)],
        ])
          gains[sex + age + group] = f * a * k;
      }
      gains[sex + "maxmuscle-averageweight"] = (f * p.muscle) / 100;
      gains[sex + "averagemuscle-" + (p.mass > 0 ? "max" : "min") + "weight"] =
        (f * Math.abs(p.mass)) / 100;
    }
    function signed(k, value) {
      gains[k + (value > 0 ? "incr" : "decr")] = Math.abs(value) / 100;
    }
    signed("chin-width", p.jaw - 20 * style);
    signed("chin-height", p.chin + 30 * style);
    signed("nose-scale-horiz", p.nose);
    signed("nose-scale-depth", p.bridge + 45 * style);
    signed("mouth-scale-horiz", p.mouth);
    signed("mouth-scale-vert", p.lips);
    signed("eye-scale", p.eyes + 55 * style);
    signed("cheek-bones", p.cheek + 75 * style);
    signed("cheek-volume", p.full - 65 * style);
    signed("head-scale-horiz", p.width);
    signed("head-scale-vert", p.length + 20 * style);
    signed("torso-vshape", p.shoulder);
    gains[p.brow < 0 ? "down" : "up"] = Math.abs(p.brow) / 100;
    gains.diamond = style * 0.65;
    gains.square = Math.max(p.square / 100, 0);
    gains.round = Math.max(-p.square / 100, 0);
    db.layers.forEach((k, i) => wasm.weight(i, gains[k] || 0));
    const pos = new Float32Array(wasm.memory.buffer, wasm.deform(), n);
    let ground = Infinity;
    for (const i of db.parts.skin.src)
      ground = Math.min(ground, pos[3 * i + 1]);
    const factor =
      p.height /
      (10 *
        (Math.max(...db.parts.skin.src.map((i) => pos[3 * i + 1])) - ground));
    for (let i = 0; i < n; i += 3) {
      pos[i] *= 0.1;
      pos[i + 1] = (pos[i + 1] - ground) * factor * 0.1;
      pos[i + 2] *= 0.1;
    }
    return pos;
  }
  return async function build(p) {
    const group = new T.Group();
    group.name = "Forma";
    const items = [
      ["Skin", "skin", "skin" + p.skin + ".jpg", p.tone],
      ["Eyes", "high-poly", p.iris + ".png"],
      ["Brows", p.brows, null, p.hairTint],
      ["Lashes", "eyelashes01"],
      ["Teeth", "teeth_base"],
      ["Outfit", p.outfit, null, p.fabric],
      ["Boots", "shoes01"],
    ];
    if (p.hair !== "none") items.push(["Hair", p.hair, null, p.hairTint]);
    const maps = await Promise.all(
      items.map(([, id, file]) => load(file || db.parts[id].tex)),
    );
    const normals = await Promise.all(
      items.map(([label, id]) =>
        ["Boots", "Outfit"].includes(label) && id !== "male_elegantsuit01"
          ? load(id + "_normal.jpg")
          : null,
      ),
    );
    const pos = sculpt(p);
    const center = (ids) =>
      ids
        .reduce((v, i) => v.add(new V().fromArray(pos, i * 3)), new V())
        .divideScalar(ids.length);
    const rig = {};
    for (const [name, parent, head, tail] of db.bones) {
      const bone = new T.Bone();
      bone.name = name;
      const origin = center(head),
        axis = center(tail).sub(origin);
      bone.userData.length = axis.length();
      rig[name] = {
        bone,
        origin,
        rot: new Q().setFromUnitVectors(new V(0, 1, 0), axis.normalize()),
        parent,
      };
    }
    for (const entry of Object.values(rig)) {
      const { bone, origin, rot, parent } = entry,
        up = rig[parent];
      (up?.bone || group).add(bone);
      bone.position.copy(origin);
      bone.quaternion.copy(rot);
      if (up) {
        const inv = up.rot.clone().invert();
        bone.position.sub(up.origin).applyQuaternion(inv);
        bone.quaternion.premultiply(inv);
      }
      entry.rest = bone.quaternion.clone();
    }
    group.updateMatrixWorld(true);
    const skeleton = new T.Skeleton(db.bones.map(([k]) => rig[k].bone));
    const hidden = new Set([
      ...db.parts[p.outfit].hide,
      ...db.parts.shoes01.hide,
    ]);
    items.forEach(([label, id, file, tint], index) => {
      const { src, idx, uv, bi, bw, ref, scale } = db.parts[id];
      const g = new T.BufferGeometry(),
        vertices = new Float32Array(src.length * 3);
      const stretch = scale.map(
        ([a, b, d], j) => Math.abs(pos[3 * a + j] - pos[3 * b + j]) / d,
      );
      src.forEach((v, i) => {
        const r = ref[v];
        for (let j = 0; j < 3; j++)
          vertices[i * 3 + j] = r
            ? r[3] * pos[r[0] * 3 + j] +
              r[4] * pos[r[1] * 3 + j] +
              r[5] * pos[r[2] * 3 + j] +
              r[6 + j] * stretch[j]
            : pos[v * 3 + j];
      });
      let tris = idx;
      if (id === "skin") {
        tris = [];
        for (let i = 0; i < idx.length; i += 3)
          if (
            !hidden.has(src[idx[i]]) ||
            !hidden.has(src[idx[i + 1]]) ||
            !hidden.has(src[idx[i + 2]])
          )
            tris.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      g.setIndex(tris);
      for (const [key, data, size] of [
        ["position", vertices, 3],
        ["uv", uv, 2],
        ["skinIndex", bi, 4],
        ["skinWeight", bw, 4],
      ])
        g.setAttribute(
          key,
          key === "skinIndex"
            ? new T.Uint16BufferAttribute(data, size)
            : new T.Float32BufferAttribute(data, size),
        );
      g.computeVertexNormals();
      // Average normals across UV seams.
      const normal = g.attributes.normal,
        acc = [];
      src.forEach((v, i) =>
        (acc[v] ??= new V()).add(new V().fromBufferAttribute(normal, i)),
      );
      src.forEach((v, i) =>
        (acc[v].lengthSq() ? acc[v].normalize() : new V(0, 1, 0)).toArray(
          normal.array,
          i * 3,
        ),
      );
      const mask = ["Brows", "Hair", "Lashes"].includes(label);
      const mat = new T.MeshStandardMaterial({
        name: label,
        map: maps[index],
        normalMap: normals[index],
        normalScale: new T.Vector2(0.7, 0.7),
        color: tint || "#ffffff",
        roughness: label === "Eyes" ? 0.18 : label === "Skin" ? 0.62 : 0.83,
        side: id === "skin" ? T.FrontSide : T.DoubleSide,
        alphaTest: label === "Eyes" ? 0.5 : mask ? 0.31 : 0,
        alphaToCoverage: mask,
      });
      const mesh = new T.SkinnedMesh(g, mat);
      mesh.name = label;
      mesh.normalizeSkinWeights();
      mesh.bind(skeleton, new T.Matrix4());
      mesh.frustumCulled = false;
      group.add(mesh);
    });
    function pose(settings, time = 0) {
      const motion = Math.sin((time * Math.PI) / 2);
      function rotate(name, x, y, z) {
        const { bone, rest, parent } = rig[name],
          up = rig[parent].rot;
        bone.quaternion
          .copy(up)
          .invert()
          .multiply(new Q().setFromEuler(new T.Euler(x, y, z)))
          .multiply(up)
          .multiply(rest);
      }
      rotate(
        "neck03",
        settings.nod * 0.01,
        settings.turn * 0.012 + motion * 0.115,
        settings.tilt * 0.01,
      );
      rotate("spine02", motion * 0.024, settings.twist * 0.009, 0);
      for (const s of [-1, 1]) {
        const suffix = s === 1 ? ".L" : ".R";
        rotate("upperarm01" + suffix, 0, 0, -s * settings.arms * 0.01);
        rotate("lowerarm01" + suffix, -settings.bend * 0.014, 0, 0);
      }
      group.updateMatrixWorld(true);
    }
    function clip() {
      const times = Array.from({ length: 33 }, (_, i) => i / 8);
      const keys = [
        "neck03",
        "spine02",
        "upperarm01.L",
        "upperarm01.R",
        "lowerarm01.L",
        "lowerarm01.R",
      ];
      const values = keys.map(() => []);
      for (const t of times) {
        pose(p, t);
        keys.forEach((k, i) =>
          values[i].push(...rig[k].bone.quaternion.toArray()),
        );
      }
      return new T.AnimationClip(
        "Idle",
        4,
        keys.map(
          (k, i) =>
            new T.QuaternionKeyframeTrack(
              rig[k].bone.uuid + ".quaternion",
              times,
              values[i],
            ),
        ),
      );
    }
    return {
      group,
      pose,
      rig,
      skeleton,
      dispose() {
        skeleton.dispose();
        group.children
          .filter((x) => x.isMesh)
          .forEach((x) => {
            x.geometry.dispose();
            x.material.dispose();
          });
      },
      async exportGLB(animated) {
        const animations = animated ? [clip()] : [];
        for (const { bone, rest } of Object.values(rig))
          bone.quaternion.copy(rest);
        group.updateMatrixWorld(true);
        return new GLTFExporter().parseAsync(group, {
          binary: true,
          animations,
          trs: true,
        });
      },
    };
  };
}
