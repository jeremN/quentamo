import { BufferAttribute, Vector3, MathUtils } from "three";

// Keep the cage at the start of every buffer. Attachments, lip tracking and
// procedural hair continue to refer to the same landmark indices.
function topology(g, src) {
  const count = src.length,
    tri = g.index.array;
  const edges = [],
    local = new Map(),
    weld = new Map(),
    ids = src.slice();
  let next = Math.max(...src) + 1;
  const index = [];
  function midpoint(a, b) {
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (local.has(key)) return local.get(key);
    const id = count + edges.length;
    local.set(key, id);
    edges.push([a, b]);
    // Surface normals cross UV cuts, texture coordinates never do.
    const pair = Math.min(src[a], src[b]) + ":" + Math.max(src[a], src[b]);
    if (!weld.has(pair)) weld.set(pair, next++);
    ids.push(weld.get(pair));
    return id;
  }
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    const ab = midpoint(a, b),
      bc = midpoint(b, c),
      ca = midpoint(c, a);
    index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { edges, index, ids, next };
}

function extend(attr, edges) {
  const n = attr.itemSize,
    src = attr.array;
  const data = new src.constructor(src.length + n * edges.length);
  data.set(src);
  let j = src.length;
  for (const [a, b] of edges)
    for (let k = 0; k < n; k++)
      data[j++] = (src[a * n + k] + src[b * n + k]) * 0.5;
  const result = new BufferAttribute(data, n);
  result.name = attr.name;
  return result;
}

function weights(g, edges) {
  const { skinIndex, skinWeight } = g.attributes;
  const start = skinIndex.count;
  const indices = new Uint16Array((start + edges.length) * 4),
    weights = new Float32Array(indices.length);
  indices.set(skinIndex.array);
  weights.set(skinWeight.array);
  edges.forEach(([a, b], i) => {
    const merged = new Map();
    for (const id of [a, b])
      for (let k = 0; k < 4; k++) {
        const bone = indices[4 * id + k],
          w = weights[4 * id + k];
        if (w > 0) merged.set(bone, (merged.get(bone) || 0) + w);
      }
    const top = [...merged]
      .sort(([ia, wa], [ib, wb]) => wb - wa || ia - ib)
      .slice(0, 4);
    const total = top.reduce((sum, p) => sum + p[1], 0);
    top.forEach(([bone, w], j) => {
      indices[(start + i) * 4 + j] = bone;
      weights[(start + i) * 4 + j] = w / total;
    });
  });
  g.setAttribute("skinIndex", new BufferAttribute(indices, 4));
  g.setAttribute("skinWeight", new BufferAttribute(weights, 4));
}

function roundEdges(g, edges, count) {
  const { position, normal } = g.attributes;
  const e = new Vector3(),
    u = new Vector3(),
    v = new Vector3(),
    p = new Vector3(),
    d = new Vector3();
  edges.forEach(([a, b], i) => {
    e.fromBufferAttribute(position, b).sub(p.fromBufferAttribute(position, a));
    u.fromBufferAttribute(normal, a);
    v.fromBufferAttribute(normal, b);
    // Cubic Hermite midpoint using the edge projected onto both tangent
    // planes. Dampen at creases and cap displacement at two millimetres.
    const fade = MathUtils.smoothstep(u.dot(v), 0.1, 0.65);
    d.copy(v)
      .multiplyScalar(e.dot(v))
      .addScaledVector(u, -e.dot(u))
      .multiplyScalar(fade / 8)
      .clampLength(0, Math.min(0.002, e.length() * 0.11));
    p.fromBufferAttribute(position, count + i).add(d);
    position.setXYZ(count + i, p.x, p.y, p.z);
  });
}

// Compute the normal change for each individual expression and corrective
// from its displaced triangles. Accumulate by welded id, including UV seams.
function morphNormals(g, { ids, index, next }) {
  const pos = g.attributes.position.array;
  const sum = new Float32Array(next * 3),
    points = new Float32Array(pos.length);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  function normals(delta) {
    sum.fill(0);
    if (delta)
      for (let i = 0; i < pos.length; i++) points[i] = pos[i] + delta[i];
    const p = delta ? points : pos;
    for (let i = 0; i < index.length; i += 3) {
      a.fromArray(p, 3 * index[i]);
      b.fromArray(p, 3 * index[i + 1]).sub(a);
      c.fromArray(p, 3 * index[i + 2]).sub(a);
      b.cross(c);
      for (let j = 0; j < 3; j++) {
        const k = 3 * ids[index[i + j]];
        sum[k] += b.x;
        sum[k + 1] += b.y;
        sum[k + 2] += b.z;
      }
    }
    for (let i = 0; i < sum.length; i += 3)
      a.fromArray(sum, i).normalize().toArray(sum, i);
    return sum;
  }
  const base = normals().slice();
  g.morphAttributes.normal = g.morphAttributes.position.map((attr) => {
    const out = new Float32Array(pos.length);
    if (attr.array.some((x) => x !== 0)) {
      normals(attr.array);
      for (let i = 0; i < ids.length; i++) {
        const k = 3 * ids[i];
        for (let j = 0; j < 3; j++) out[i * 3 + j] = sum[k + j] - base[k + j];
      }
    }
    const target = new BufferAttribute(out, 3);
    target.name = attr.name;
    return target;
  });
}

export function refineSkin(g, src, skeleton) {
  const data = topology(g, src);
  const { edges, index } = data;
  weights(g, edges);
  for (const key of ["position", "uv", "normal", "color", "dermis"])
    g.setAttribute(key, extend(g.attributes[key], edges));
  // Pruning to four joints can drop a weak terminal phalanx. Do not
  // spread its thin-tissue coefficient onto the palm or proximal segment.
  const { skinWeight, skinIndex, dermis } = g.attributes;
  const thin = skeleton.bones.map((b) =>
    /^(head$|ear|finger[1-5]-[23]\.)/.test(b.name),
  );
  for (let i = src.length; i < dermis.count; i++) {
    if (!dermis.getY(i)) continue;
    let valid = false;
    for (let k = 0; k < 4; k++)
      if (
        skinWeight.getComponent(i, k) >= 0.01 &&
        thin[skinIndex.getComponent(i, k)]
      )
        valid = true;
    if (!valid) dermis.setY(i, 0);
  }
  roundEdges(g, edges, src.length);
  g.normalizeNormals();
  g.morphAttributes.position = g.morphAttributes.position.map((attr) =>
    extend(attr, edges),
  );
  g.setIndex(index);
  morphNormals(g, data);
}
