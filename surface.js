import * as T from "three";
// The MakeHuman high-poly atlas has a second shell mapped to the lower right
// transparent patch. Keep that surface as a separate clear optical layer.
export function eyeFaces(part, outer) {
  const faces = [];
  for (let i = 0; i < part.idx.length; i += 3) {
    let u = 0,
      v = 0;
    for (let j = 0; j < 3; j++) {
      const k = part.idx[i + j] * 2;
      u += part.uv[k];
      v += part.uv[k + 1];
    }
    const lens = (u / 3 - 0.935) ** 2 + (v / 3 - 0.067) ** 2 < 0.059 ** 2;
    if (lens === outer)
      faces.push(part.idx[i], part.idx[i + 1], part.idx[i + 2]);
  }
  return faces;
}
let studio;
function softBoxes() {
  if (studio) return studio;
  const w = 256,
    h = 128;
  const pixels = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const key = Math.abs(x - 201) < 6 && Math.abs(y - 80) < 4;
      const fill = Math.abs(x - 161) < 3 && Math.abs(y - 74) < 7;
      const luminance = key ? 190 : fill ? 55 : 0;
      for (let c = 0; c < 3; c++)
        pixels[i + c] = T.DataUtils.toHalfFloat(luminance);
      pixels[i + 3] = T.DataUtils.toHalfFloat(1);
    }
  studio = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType);
  studio.mapping = T.EquirectangularReflectionMapping;
  studio.needsUpdate = true;
  return studio;
}
export function cornea() {
  return new T.MeshPhysicalMaterial({
    name: "Cornea",
    color: "#10151a",
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    roughness: 0.105,
    ior: 1.376,
    envMap: softBoxes(),
    envMapIntensity: 3.4,
  });
}

// Bake the chosen pigment into the exported base colour. Keep shared source
// textures immutable so multiple variations can render concurrently.
export async function complexion(skin, p, load) {
  if (!p.stubble && !p.freckles) return null;
  const canvas = document.createElement("canvas");
  canvas.width = skin.image.width;
  canvas.height = skin.image.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(skin.image, 0, 0);
  for (const key of ["freckles", "stubble"]) {
    if (!p[key]) continue;
    const mask = await load(key + ".png");
    ctx.globalAlpha = p[key] / 100;
    ctx.drawImage(mask.image, 0, 0, canvas.width, canvas.height);
  }
  const map = new T.CanvasTexture(canvas);
  map.name = "Complexion";
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Preserve the original sclera and capillaries. Radially remap the annulus
// between pupil and limbus so dilation never stretches the outer iris.
export function irisMap(source, p) {
  if (!source.image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source.image, 0, 0, 1024, 1024);
  const im = ctx.getImageData(0, 0, 1024, 1024),
    original = im.data.slice();
  const pupil = 0.19 + p.pupil * 0.0038,
    limbus = p.limbus / 100;
  for (const [cx, cy] of [
    [298, 726],
    [726, 298],
  ]) {
    for (let y = -122; y <= 122; y++)
      for (let x = -122; x <= 122; x++) {
        const r = Math.hypot(x, y) / 119;
        if (r >= 1.02) continue;
        const t = Math.max(0, (r - pupil) / (1 - pupil));
        const theta =
          Math.atan2(y, x) +
          0.013 * Math.sin(16 * t + Math.sin(7 * Math.atan2(y, x)));
        const rr = 119 * (0.341 + 0.659 * t);
        const i = 4 * ((cy + y) * 1024 + cx + x),
          j =
            4 *
            ((cy + Math.round(rr * Math.sin(theta))) * 1024 +
              cx +
              Math.round(rr * Math.cos(theta)));
        const fibres =
          0.14 * Math.sin(129 * theta + 3 * t) +
          0.12 * Math.cos(207 * theta - 2 * t) +
          0.1 * Math.sin(63 * theta + Math.sin(theta * 23));
        const ring = Math.exp(
          -(((t - 0.22 - 0.055 * Math.sin(21 * theta)) / 0.055) ** 2),
        );
        const shade =
          (1.15 + fibres + 0.2 * ring) *
          (1 - limbus * T.MathUtils.smoothstep(r, 0.8, 0.98));
        const blend = T.MathUtils.smoothstep(r, pupil - 0.012, pupil + 0.012);
        for (let c = 0; c < 3; c++) {
          const value = T.MathUtils.lerp(
            5 + c * 2,
            original[j + c] * shade,
            blend,
          );
          im.data[i + c] = T.MathUtils.lerp(
            value,
            original[i + c],
            T.MathUtils.smoothstep(r, 0.965, 1.02),
          );
        }
      }
  }
  ctx.putImageData(im, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.name = "Iris";
  return tex;
}
