import { sparseMorphs } from "./sparse.js";
import { refineSkin } from "./refine.js";
import { handShapes } from "./hands.js";
import { deltoidShapes } from "./shoulder.js";
import { jointShapes } from "./joints.js";
import { follicles, growBeard } from "./beard.js";
import { tissueRegions, tissueProfile } from "./dermis.js";
import { expressionRelief } from "./wrinkles.js";
import { separateJaw, lipField, oralColors } from "./mouth.js";
import { shapeLids } from "./eyelids.js";
import { tailShapes } from "./dynamics.js";
import { eyeFaces, irisMap, cornea, complexion } from "./surface.js";
import { groom } from "./groom.js";
import { muscleShapes } from "./muscle.js";
import { registerAnatomy, anatomyGains } from "./anatomy.js";
import {
  expressionDetails,
  faceLayers,
  attachFace,
  garment,
  performer,
} from "./performance.js";
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
const V = T.Vector3,
  Q = T.Quaternion;
async function unzip(name) {
  const r = await fetch("./" + name + ".gz");
  if (r.headers.get("content-encoding") === "gzip") return r;
  return new Response(r.body.pipeThrough(new DecompressionStream("gzip")));
}
const atlas = new Map();
const loader = new T.TextureLoader(),
  cache = new Map();
function load(file) {
  if (!cache.has(file))
    cache.set(
      file,
      loader.loadAsync("./" + file).then((t) => {
        t.colorSpace =
          file === "expression-height.png" ||
          /^skin_(normal|rough)(_4k)?\.jpg$/.test(file) ||
          file.endsWith("_normal.jpg")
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
  const [db, bytes, mod, detail, extra] = await Promise.all([
    unzip("mesh").then((r) => r.json()),
    unzip("shapes").then((r) => r.arrayBuffer()),
    WebAssembly.instantiateStreaming(fetch("./atelier.wasm")),
    unzip("face").then((r) => r.json()),
    unzip("anatomy").then((r) => r.json()),
  ]);
  const wasm = mod.instance.exports,
    n = db.count * 3;
  let beardField;
  const tissue = tissueRegions(
    new Float32Array(bytes, 0, n),
    db.parts.skin,
    db.bones,
  );
  db.layers.forEach((key, i) => {
    const ptr = wasm.add_layer(n);
    new Float32Array(wasm.memory.buffer, ptr, n).set(
      new Float32Array(bytes, i * n * 4, n),
    );
  });
  registerAnatomy(wasm, db.layers, n, extra);
  function sculpt(p) {
    const gains = { base: 1 };
    anatomyGains(p, gains);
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
    // Scale around the base of the neck. Adult head size changes much less
    // than standing height. Blend through the neck to avoid a visible seam.
    const top = Math.max(...db.parts.skin.src.map((i) => pos[3 * i + 1]));
    const anchor = db.bones.find(([name]) => name === "neck02")[2];
    const pivot =
      anchor.reduce((sum, id) => sum + pos[id * 3 + 1], 0) / anchor.length;
    const factor = (p.height / (10 * (top - ground))) ** 0.35;
    const torso = (p.height * 0.1 - (top - pivot) * factor) / (pivot - ground);
    for (let i = 0; i < n; i += 3) {
      const blend = T.MathUtils.smoothstep(
        pos[i + 1],
        pivot - 0.32,
        pivot + 0.32,
      );
      const scale = T.MathUtils.lerp(torso, factor, blend);
      pos[i] *= scale * 0.1;
      pos[i + 1] =
        ((pivot - ground) * torso + (pos[i + 1] - pivot) * scale) * 0.1;
      pos[i + 2] *= scale * 0.1;
    }
    return { pos, factor };
  }
  return async function build(p) {
    const group = new T.Group();
    group.name = "Forma";
    const items = [
      ["Skin", "skin", "skin" + p.skin + ".jpg", p.tone],
      ["Eyes", "high-poly", p.iris + ".png"],
      ["Cornea", "high-poly", p.iris + ".png"],
      ["Brows", p.brows, null, p.hairTint],
      ["Lashes", "eyelashes01"],
      ["Teeth", "teeth_base", null, "#ded2c9"],
      ["Tongue", "tongue01", null, "#b98585"],
      ["Outfit", p.outfit, null, p.fabric],
      ["Boots", "shoes01"],
    ];
    if (p.hair !== "none") items.push(["Hair", p.hair, null, p.hairTint]);
    const maps = await Promise.all(
      items.map(([, id, file]) => load(file || db.parts[id].tex)),
    );
    const iris = irisMap(maps[1], p);
    if (iris) maps[1] = iris;
    const pigment = await complexion(maps[0], p, load);
    if (pigment) maps[0] = pigment;
    const suffix = p.surfaceQuality === "portrait" ? "_4k" : "";
    const normals = await Promise.all(
      items.map(([label, id]) =>
        label === "Skin"
          ? load("skin_normal" + suffix + ".jpg")
          : ["Boots", "Outfit"].includes(label) && id !== "male_elegantsuit01"
            ? load(id + "_normal.jpg")
            : null,
      ),
    );
    const [roughness, relief] = await Promise.all([
      load("skin_rough" + suffix + ".jpg"),
      load("expression-height.png"),
    ]);
    let guides;
    if (p.hair !== "none" && p.fibres > 0) {
      if (!atlas.has(p.hair))
        atlas.set(
          p.hair,
          unzip(p.hair + ".guides")
            .then((r) => r.arrayBuffer())
            .then((b) => new Uint16Array(b)),
        );
      guides = await atlas.get(p.hair);
    }
    const { pos, factor } = sculpt(p);
    const layers = faceLayers(detail.faces, p, db.count, factor);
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
    expressionDetails(layers, pos, rig);
    const shade = lipField(pos, layers);
    const lids = shapeLids(pos, layers, p, rig);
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
    const curves = {};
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
      const surface = label === "Skin" || label === "Lashes" ? lids : pos;
      src.forEach((v, i) => {
        const r = ref[v];
        for (let j = 0; j < 3; j++)
          vertices[i * 3 + j] = r
            ? r[3] * surface[r[0] * 3 + j] +
              r[4] * surface[r[1] * 3 + j] +
              r[5] * surface[r[2] * 3 + j] +
              r[6 + j] * stretch[j]
            : surface[v * 3 + j];
      });
      let tris =
        id === "high-poly" ? eyeFaces(db.parts[id], label === "Cornea") : idx;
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
      if (["Skin", "Lashes", "Brows"].includes(label))
        attachFace(g, db.parts[id], layers, label);
      if (label === "Skin" || label === "Outfit") {
        muscleShapes(g, rig, skeleton, p, label === "Outfit");
        if (label === "Skin") handShapes(g, rig);
        deltoidShapes(g, rig, skeleton, label === "Outfit");
        jointShapes(
          g,
          rig,
          skeleton,
          label === "Skin" ? idx : null,
          curves,
          p.glide,
        );
      }
      if (label === "Outfit")
        garment(
          g,
          rig,
          id === "male_casualsuit05" || id === "male_elegantsuit01",
        );
      if (label === "Skin") {
        const profile = tissueProfile(tissue, pos, normal, src, p);
        g.setAttribute("dermis", profile);
        const colors = new Float32Array(src.length * 3);
        const amount = p.style / 100;
        const eye = rig["eye.L"].origin;
        const n = new V();
        for (let i = 0; i < src.length; i++) {
          const occlusion = shade[src[i]] * detail.ao[i] ** (1.25 + amount);
          const x = Math.abs(vertices[3 * i]),
            y = vertices[3 * i + 1],
            z = vertices[3 * i + 2];
          const cheek = Math.exp(
            -(
              ((x - eye.x - 0.017) / 0.033) ** 2 +
              ((y - eye.y + 0.034) / 0.024) ** 2 +
              ((z - eye.z + 0.002) / 0.052) ** 2
            ),
          );
          const warmth = cheek * p.flush * 0.01;
          const shadow =
            amount * amount * Math.min(1, Math.max(0, 0.35 - normal.getY(i)));
          colors.set(
            [
              occlusion ** 0.76 * (1 + 0.12 * warmth - 0.19 * shadow),
              occlusion * (1 - 0.28 * warmth - 0.21 * shadow),
              occlusion ** 1.06 * (1 - 0.2 * warmth + 0.06 * shadow),
            ],
            3 * i,
          );
          const blood = profile.getZ(i);
          colors[3 * i] *= 1 + 0.14 * blood;
          colors[3 * i + 1] *= 1 - 0.32 * blood;
          colors[3 * i + 2] *= 1 - 0.23 * blood;
          // Blend toward planar normals in the illustrated end of the range.
          if (amount > 0.25) {
            n.fromBufferAttribute(normal, i);
            const plane = n.clone().multiplyScalar(5).round().normalize();
            n.lerp(plane, (amount - 0.25) * 1.17)
              .normalize()
              .toArray(normal.array, i * 3);
          }
        }
        g.setAttribute("color", new T.BufferAttribute(colors, 3));
      }
      if (label === "Teeth" || label === "Tongue")
        g.setAttribute(
          "color",
          new T.BufferAttribute(oralColors(g, label, skeleton), 3),
        );
      const mask = ["Brows", "Hair", "Lashes"].includes(label);
      const fine = label === "Brows" || label === "Lashes";
      const mat =
        label === "Cornea"
          ? cornea()
          : new T.MeshStandardMaterial({
              name: label,
              vertexColors: g.hasAttribute("color"),
              roughnessMap: label === "Skin" ? roughness : null,
              map: maps[index],
              normalMap: normals[index],
              normalScale: new T.Vector2(1, 1).multiplyScalar(
                label === "Skin"
                  ? p.pores * 0.009 * (1 - p.style * 0.008)
                  : 0.7,
              ),
              color: tint || "#ffffff",
              roughness:
                label === "Eyes"
                  ? 0.39
                  : label === "Skin"
                    ? 0.78 - p.gloss * 0.0046
                    : label === "Hair"
                      ? 0.74
                      : 0.83,
              side: id === "skin" ? T.FrontSide : T.DoubleSide,
              transparent: fine,
              depthWrite: !fine,
              alphaTest:
                label === "Eyes" ? 0.5 : fine ? 0.015 : mask ? 0.21 : 0,
              alphaToCoverage: mask && !fine,
            });
      const mesh = new T.SkinnedMesh(g, mat);
      mesh.name = label;
      if (fine) mesh.renderOrder = 2;
      mesh.castShadow = ![
        "Brows",
        "Eyes",
        "Cornea",
        "Lashes",
        "Tongue",
        "Teeth",
      ].includes(label);
      mesh.receiveShadow = !["Hair", "Brows", "Lashes", "Cornea"].includes(
        label,
      );
      mesh.normalizeSkinWeights();
      if (label === "Skin") separateJaw(g, rig, skeleton);
      if (label === "Skin" && p.skinMesh === "fine") {
        refineSkin(g, src, skeleton);
        mesh.userData.refinedSkin = true;
      }
      mesh.bind(skeleton, new T.Matrix4());
      mesh.frustumCulled = false;
      group.add(mesh);
      if (label === "Hair" && guides) {
        const fibres = groom(
          mesh,
          guides,
          p,
          rig,
          group.getObjectByName("Skin"),
        );
        if (fibres) group.add(fibres);
      }
    });
    if (p.beard || p.moustache) {
      beardField ??= follicles(new Float32Array(bytes, 0, n), db.parts.skin);
      const beard = growBeard(
        group.getObjectByName("Skin"),
        beardField,
        p,
        rig,
      );
      if (beard) group.add(beard);
    }
    tailShapes(group, rig, p);
    const { syncFolds, setLighting } = expressionRelief(
      group.getObjectByName("Skin"),
      relief,
    );
    const { pose, clip, reset } = performer(group, rig, p, wasm, curves);
    const [upperLip, lowerLip] = [474, 523].map((id) =>
      db.parts.skin.src.indexOf(id),
    );
    return {
      group,
      setLighting,
      mouthFocus() {
        const skin = group.getObjectByName("Skin");
        return skin
          .getVertexPosition(upperLip, new V())
          .lerp(skin.getVertexPosition(lowerLip, new V()), 0.5)
          .applyMatrix4(skin.matrixWorld);
      },
      pose(...args) {
        pose(...args);
        syncFolds();
      },
      rig,
      skeleton,
      dispose() {
        pigment?.dispose();
        iris?.dispose();
        skeleton.dispose();
        group.children
          .filter((x) => x.isMesh)
          .forEach((x) => {
            x.geometry.dispose();
            x.material.dispose();
          });
      },
      async exportGLB(animated, reel = false) {
        const animations = animated ? [clip(reel)] : [];
        reset();
        group.updateMatrixWorld(true);
        const buffer = await new GLTFExporter().parseAsync(group, {
          binary: true,
          animations,
          trs: true,
        });
        return p.skinMesh === "fine" ? sparseMorphs(buffer) : buffer;
      },
    };
  };
}
