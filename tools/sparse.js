import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { sparseMorphs } from "../sparse.js";

function unpack(buffer) {
  const size = new DataView(buffer).getUint32(12, true);
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, size)),
  );
  const view = (i) => {
    const v = doc.bufferViews[i];
    assert.equal(v.byteOffset % 4, 0);
    return new Uint8Array(buffer, 28 + size + v.byteOffset, v.byteLength);
  };
  return { doc, view };
}
const file = await readFile(process.argv[2]);
const input = file.buffer.slice(
  file.byteOffset,
  file.byteOffset + file.byteLength,
);
const output = sparseMorphs(input);
const a = unpack(input),
  b = unpack(output);
let hits = 0;
for (const [i, target] of b.doc.accessors.entries()) {
  const orig = a.view(a.doc.accessors[i].bufferView);
  if (!target.sparse) {
    assert.deepEqual(b.view(target.bufferView), orig);
    continue;
  }
  const { count, indices, values } = target.sparse;
  const bytes = b.view(indices.bufferView);
  const Id = indices.componentType === 5123 ? Uint16Array : Uint32Array;
  const ids = new Id(bytes.buffer, bytes.byteOffset, count);
  const data = b.view(values.bufferView);
  const restored = new Uint8Array(12 * target.count);
  ids.forEach((v, j) => {
    assert(v < target.count && (!j || v > ids[j - 1]));
    restored.set(data.subarray(j * 12, j * 12 + 12), v * 12);
  });
  const before = new Float32Array(
    orig.buffer,
    orig.byteOffset,
    orig.length / 4,
  );
  const after = new Float32Array(restored.buffer);
  assert(before.every((v, k) => v === after[k]));
  hits++;
}
for (const { bufferView } of a.doc.images)
  assert.deepEqual(a.view(bufferView), b.view(bufferView));
assert(hits > 0 && output.byteLength < input.byteLength);
console.log(
  hits,
  "sparse accessors verified",
  input.byteLength,
  output.byteLength,
);
