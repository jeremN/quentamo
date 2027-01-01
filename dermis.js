import { BufferAttribute, MathUtils, Ray, Vector3 } from "three";

const { smoothstep, clamp } = MathUtils;

// Locate tissue on the undeformed hm08 mesh, then measure the actual
// distance to the opposite surface on the sculpted character.
export function tissueRegions(base, part, bones) {
  const area = new Float32Array(base.length);
  const ears = [];
  for (const id of new Set(part.src)) {
    const i = 3 * id,
      x = Math.abs(base[i]),
      y = base[i + 1],
      z = base[i + 2];
    const ear =
      smoothstep(x, 0.696, 0.79) *
      (1 - smoothstep(Math.abs(y - 7.12), 0.23, 0.34)) *
      (1 - smoothstep(Math.abs(z - 0.46), 0.12, 0.25));
    if (ear > 0) ears.push(id);
    const zone = (cx, cy, w, h) =>
      Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2)) *
      smoothstep(z, 1, 1.35);
    const cheek = zone(0.37, 7.02, 0.185, 0.21);
    const nose = zone(0.065, 6.91, 0.121, 0.133);
    const lip = zone(0, 6.615, 0.215, 0.085);
    const lid = zone(0.32, 7.28, 0.157, 0.082);
    area[i] = clamp(
      0.24 + 0.27 * cheek + 0.37 * nose + 0.36 * lip + 0.26 * lid + 0.68 * ear,
      0,
      1,
    );
    area[i + 1] = ear;
    area[i + 2] = clamp(
      0.42 * cheek + 0.86 * nose + 0.7 * lip + 0.51 * lid + 0.96 * ear,
      0,
      1,
    );
  }
  // Isolate each digit before ray casting so neighbouring fingers cannot
  // be mistaken for the far side of the same fingertip.
  const digits = new Map();
  part.src.forEach((v, i) => {
    for (let k = 4 * i; k < 4 * i + 4; k++) {
      const match = /^finger([1-5])-([23])\.([LR])$/.exec(bones[part.bi[k]][0]);
      const w = part.bw[k];
      if (!match || w < 0.01) continue;
      const key = match[1] + match[3];
      if (!digits.has(key)) digits.set(key, { ids: new Set(), faces: [] });
      digits.get(key).ids.add(v);
      const strength = w * (match[2] === "3" ? 1 : 0.32);
      area[3 * v] = Math.max(area[3 * v], 0.24 + 0.32 * strength);
      area[3 * v + 1] = Math.max(area[3 * v + 1], strength);
      area[3 * v + 2] = Math.max(area[3 * v + 2], 0.54 * strength);
    }
  });
  const earIds = new Set(ears);
  const patches = [{ ids: earIds, faces: [] }, ...digits.values()];
  for (let i = 0; i < part.idx.length; i += 3) {
    const tri = part.idx.slice(i, i + 3).map((k) => part.src[k]);
    if (tri.some((id) => area[3 * id + 1] > 0))
      for (const patch of patches)
        if (tri.some((id) => patch.ids.has(id))) patch.faces.push(tri);
  }
  return { area, patches };
}

function transmission({ ids, faces }, pos, normal, index) {
  const points = new Map();
  for (const tri of faces)
    for (const v of tri)
      if (!points.has(v)) points.set(v, new Vector3().fromArray(pos, 3 * v));
  const result = new Map(),
    ray = new Ray(),
    hit = new Vector3();
  for (const id of ids) {
    ray.origin.copy(points.get(id));
    ray.direction.fromBufferAttribute(normal, index.get(id)).negate();
    let thickness = 0.018;
    for (const tri of faces) {
      if (tri.includes(id)) continue;
      const a = points.get(tri[0]);
      if (a.x * ray.origin.x < 0 || a.distanceToSquared(ray.origin) > 0.0016)
        continue;
      if (
        ray.intersectTriangle(
          a,
          points.get(tri[1]),
          points.get(tri[2]),
          false,
          hit,
        )
      ) {
        const d = hit.distanceTo(ray.origin);
        if (d > 0.0002) thickness = Math.min(thickness, d);
      }
    }
    result.set(id, Math.exp(-thickness / 0.006));
  }
  // Soften the discontinuities at grazing rays and folded cartilage.
  const accum = new Map([...ids].map((id) => [id, [result.get(id) * 3, 3]]));
  for (const tri of faces)
    for (const v of tri) {
      if (!accum.has(v)) continue;
      const pair = accum.get(v);
      for (const k of tri)
        if (k !== v) {
          pair[0] += result.get(k) || 0;
          pair[1]++;
        }
    }
  for (const [id, [sum, count]] of accum) result.set(id, sum / count);
  return result;
}

// One portable glTF custom attribute. X controls scattering, Y thin-tissue
// transmission, Z local blood colour. Duplicated UV vertices share one value.
export function tissueProfile(regions, pos, normal, src, p) {
  const { area } = regions;
  const through = new Map();
  if (p.translucency) {
    const index = new Map();
    src.forEach((v, i) => index.set(v, i));
    for (const patch of regions.patches)
      for (const [id, value] of transmission(patch, pos, normal, index))
        through.set(id, value);
  }
  const data = new Float32Array(src.length * 3);
  const realism = 1 - p.style * 0.006;
  src.forEach((v, i) => {
    const j = 3 * v;
    data[3 * i] = Math.min(1, area[j] * p.diffusion * 0.017 * realism);
    data[3 * i + 1] =
      area[j + 1] * (through.get(v) || 0) * p.translucency * 0.01 * realism;
    data[3 * i + 2] = area[j + 2] * p.perfusion * 0.01;
  });
  return new BufferAttribute(data, 3);
}

// Studio approximation. Three's standard BRDF continues to handle reflected
// light. Only the key's shadow transition and backlit ears and fingers get extra light.
export function tissueLight(skin, tsl) {
  const mat = skin.material;
  const keyDir = new Vector3(),
    rimDir = new Vector3(),
    keyRGB = new Vector3(),
    rimRGB = new Vector3();
  const compile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader) => {
    compile(shader);
    for (const [name, value] of Object.entries({
      keyDir,
      rimDir,
      keyRGB,
      rimRGB,
    }))
      shader.uniforms[name] = { value };
    shader.vertexShader =
      "attribute vec3 dermis; varying vec3 vDermis;\n" +
      (shader.vertexShader || "").replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vDermis = dermis;",
      );
    shader.fragmentShader =
      "varying vec3 vDermis; uniform vec3 keyDir,rimDir,keyRGB,rimRGB;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      float wrap = max(0.,1. - abs(dot(nonPerturbedNormal,keyDir))*2.4);
      float back = max(0.,-dot(nonPerturbedNormal,rimDir));
      float toward = max(0.,-dot(normalize(vViewPosition),rimDir));
      vec3 scatter = keyRGB * vec3(.064,.021,.011) * vDermis.x * wrap * wrap;
      vec3 through = rimRGB * vec3(.87,.133,.056) * vDermis.y * back * toward;
      outgoingLight += diffuseColor.rgb * (scatter + through);
      #include <opaque_fragment>`,
      );
  };
  if (tsl) {
    const {
      attribute,
      normalView,
      positionViewDirection,
      vec3,
      uniform,
      materialColor,
    } = tsl;
    const profile = attribute("dermis", "vec3");
    const wrap = normalView
      .dot(uniform(keyDir))
      .abs()
      .mul(2.4)
      .oneMinus()
      .max(0);
    const rim = uniform(rimDir);
    const back = normalView.dot(rim).negate().max(0);
    const toward = positionViewDirection.dot(rim).negate().max(0);
    const scatter = uniform(keyRGB)
      .mul(vec3(0.064, 0.021, 0.011))
      .mul(profile.x)
      .mul(wrap)
      .mul(wrap);
    const through = uniform(rimRGB)
      .mul(vec3(0.87, 0.133, 0.056))
      .mul(profile.y)
      .mul(back)
      .mul(toward);
    mat.emissiveNode = materialColor.rgb
      .mul(attribute("color", "vec3"))
      .mul(scatter.add(through));
  }
  return (key, rim, camera) => {
    camera.updateMatrixWorld();
    for (const [light, dir, rgb] of [
      [key, keyDir, keyRGB],
      [rim, rimDir, rimRGB],
    ]) {
      dir
        .subVectors(light.position, light.target.position)
        .transformDirection(camera.matrixWorldInverse);
      rgb
        .set(light.color.r, light.color.g, light.color.b)
        .multiplyScalar(light.visible ? light.intensity : 0);
    }
  };
}
