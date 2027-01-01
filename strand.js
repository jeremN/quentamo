import {
  BufferAttribute,
  Vector3,
  MeshPhysicalMaterial,
  SkinnedMesh,
  Matrix4,
  DoubleSide,
} from "three";

// Widen the specular lobe across each ribbon. Explicit tangents keep the
// highlight aligned even on the swept fringe, whose atlas U is constant.
export function strandMesh(g, skeleton, name, map, color, sheen) {
  const { position, normal } = g.attributes;
  const tangent = new Float32Array(position.count * 4);
  const axis = new Vector3(),
    n = new Vector3(),
    a = new Vector3();
  for (let i = 0; i < position.count; i += 2) {
    n.fromBufferAttribute(normal, i);
    axis
      .fromBufferAttribute(position, i + 1)
      .sub(a.fromBufferAttribute(position, i));
    axis.addScaledVector(n, -axis.dot(n));
    if (axis.lengthSq() < 1e-18) {
      axis.set(1, 0, 0);
      if (Math.abs(n.x) > 0.95) axis.set(0, 1, 0);
      axis.addScaledVector(n, -axis.dot(n));
    }
    axis.normalize();
    for (const j of [i, i + 1]) {
      axis.toArray(tangent, 4 * j);
      tangent[4 * j + 3] = 1;
    }
  }
  g.setAttribute("tangent", new BufferAttribute(tangent, 4));
  const mat = new MeshPhysicalMaterial({
    name,
    map,
    color,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: name === "Fibres" ? 0.12 : 0,
    anisotropy: sheen * 0.009,
    roughness: 0.54 - 0.0016 * sheen,
    specularIntensity: 0.58,
  });
  const mesh = new SkinnedMesh(g, mat);
  mesh.name = name;
  mesh.userData.sheen = sheen;
  mesh.frustumCulled = false;
  mesh.bind(skeleton, new Matrix4());
  return mesh;
}
