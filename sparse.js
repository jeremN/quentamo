// Specialised for the single-buffer GLBs emitted by Three.GLTFExporter.
// Preserve bufferView numbers used by images and all non-morph accessors.
// Each converted view becomes the packed nonzero values; append its indices.
export function sparseMorphs(glb) {
  const header = new DataView(glb);
  const jsonSize = header.getUint32(12, true);
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(glb, 20, jsonSize)),
  );
  const binStart = 28 + jsonSize;
  const views = doc.bufferViews;
  const chunks = views.map(
    (v) => new Uint8Array(glb, binStart + v.byteOffset, v.byteLength),
  );
  const targets = new Set(
    doc.meshes.flatMap((m) =>
      m.primitives.flatMap((p) =>
        (p.targets || []).flatMap((t) => Object.values(t)),
      ),
    ),
  );
  const unique = new Set(doc.accessors.map((a) => a.bufferView));
  if (unique.size !== doc.accessors.length || doc.buffers.length !== 1)
    return glb;
  for (const id of targets) {
    const a = doc.accessors[id],
      v = a.bufferView;
    if (
      a.componentType !== 5126 ||
      a.type !== "VEC3" ||
      a.byteOffset ||
      a.sparse ||
      views[v].byteLength !== 12 * a.count
    )
      continue;
    const source = new Float32Array(glb, chunks[v].byteOffset, a.count * 3);
    const Id = a.count <= 65535 ? Uint16Array : Uint32Array;
    const ids = new Id(a.count);
    let count = 0;
    for (let i = 0; i < a.count; i++)
      if (source[3 * i] || source[3 * i + 1] || source[3 * i + 2])
        ids[count++] = i;
    // A completely hidden corrective can be all zero. Keep one valid entry.
    count = Math.max(1, count);
    if (count * (12 + Id.BYTES_PER_ELEMENT) + 256 >= chunks[v].byteLength)
      continue;
    const values = new Float32Array(3 * count);
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 3; j++) values[3 * i + j] = source[3 * ids[i] + j];
    chunks[v] = new Uint8Array(values.buffer);
    views[v] = { buffer: 0, byteLength: values.byteLength };
    const byteLength = count * Id.BYTES_PER_ELEMENT;
    a.sparse = {
      count,
      indices: {
        bufferView: views.length,
        componentType: Id === Uint16Array ? 5123 : 5125,
      },
      values: { bufferView: v },
    };
    delete a.bufferView;
    views.push({ buffer: 0, byteLength });
    chunks.push(new Uint8Array(ids.buffer, 0, byteLength));
  }
  const align = (n) => Math.ceil(n / 4) * 4;
  let size = 0;
  for (const view of views) {
    view.byteOffset = size;
    size += align(view.byteLength);
  }
  doc.buffers[0].byteLength = size;
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const start = 28 + align(json.length);
  const out = new Uint8Array(start + size),
    result = new DataView(out.buffer);
  out.set(new Uint8Array(glb, 0, 20));
  result.setUint32(8, out.length, true);
  result.setUint32(12, start - 28, true);
  out.set(json, 20);
  out.fill(32, 20 + json.length, start - 8);
  result.setUint32(start - 8, size, true);
  result.setUint32(start - 4, 0x004e4942, true);
  chunks.forEach((chunk, i) => out.set(chunk, start + views[i].byteOffset));
  return out.buffer;
}
