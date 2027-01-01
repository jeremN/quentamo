import { tissueLight } from "./dermis.js";
import { ShaderChunk, Vector4 } from "three";

let tsl;
export async function setupWrinkles() {
  tsl = await import("three/tsl");
}

// The same four animated weights drive broad skin displacement, the high
// frequency normal field and the exported Blender material drivers.
const controls = ["foreheadFold", "crowFeet", "smileFoldL", "smileFoldR"];
export function expressionRelief(skin, atlas) {
  const mat = skin.material;
  const indices = controls.map((name) => skin.morphTargetDictionary[name]);
  const weights = new Vector4(0, 0, 0, 0);
  skin.userData.expressionRelief = 1;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.expressionHeight = { value: atlas };
    shader.uniforms.foldWeights = { value: weights };
    const normal = ShaderChunk.normal_fragment_maps.replace(
      "mapN.xy *= normalScale;",
      `
      mapN.xy *= normalScale;
      vec2 patchUV = (vNormalMapUv - vec2(.746,.38317))*5.;
      vec3 gains = vec3(foldWeights.xy, mix(foldWeights.w,foldWeights.z,step(.5,patchUV.y)));
      vec2 du=vec2(1./1024.,0.);
      vec3 dx=texture2D(expressionHeight,patchUV-du).rgb-texture2D(expressionHeight,patchUV+du).rgb;
      vec3 dy=texture2D(expressionHeight,patchUV-du.yx).rgb-texture2D(expressionHeight,patchUV+du.yx).rgb;
      float cavity = max(0.,dot(gains,vec3(128./255.)-texture2D(expressionHeight,patchUV).rgb));
      diffuseColor.rgb *= 1. - cavity * vec3(.64,.79,.87);
      mapN.xy += 1.92 * vec2(dot(gains,dx),dot(gains,dy));
    `,
    );
    shader.fragmentShader =
      "uniform sampler2D expressionHeight;\n" +
      "uniform vec4 foldWeights;\n" +
      shader.fragmentShader.replace("#include <normal_fragment_maps>", normal);
  };
  if (tsl) {
    const { texture, uv, vec2, vec3, uniform, normalMap, mix, step } = tsl;
    const w = uniform(weights);
    const coord = uv().sub(vec2(0.746, 0.38317)).mul(5);
    const gains = vec3(w.xy, mix(w.w, w.z, step(0.5, coord.y)));
    const slope = (offset) =>
      texture(atlas, coord.sub(offset))
        .rgb.sub(texture(atlas, coord.add(offset)).rgb)
        .dot(gains);
    const gradient = vec2(slope(vec2(1 / 1024, 0)), slope(vec2(0, 1 / 1024)));
    const cavity = vec3(128 / 255)
      .sub(texture(atlas, coord).rgb)
      .dot(gains)
      .max(0);
    mat.colorNode = tsl.materialColor.mul(
      vec3(0.64, 0.79, 0.87).mul(cavity).oneMinus(),
    );
    const base = texture(mat.normalMap).xyz;
    mat.normalNode = normalMap(
      vec3(
        base.xy
          .sub(0.5)
          .mul(vec2(mat.normalScale))
          .add(0.5)
          .add(gradient.mul(0.96)),
        base.z,
      ),
    );
  }
  return {
    setLighting: tissueLight(skin, tsl),
    syncFolds: () => {
      for (let i = 0; i < 4; i++)
        weights.setComponent(i, skin.morphTargetInfluences[indices[i]]);
    },
  };
}
