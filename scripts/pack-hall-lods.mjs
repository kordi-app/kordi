// Run after re-exporting the cat or cliff from Blender. Attach just a second
// index buffer, leaving the original positions, paint, rig and faces intact.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";

await MeshoptSimplifier.ready;
for (const [file, name, target] of [
  ["piano-tabby", "Continuous tabby skin", 8200],
  ["hall-falls", "Ravine_Cliff", 10500],
]) {
  const path = new URL("../public/world/models/" + file + ".glb", import.meta.url);
  const bytes = readFileSync(path);
  const end = 20 + bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString("utf8", 20, end));
  const data = bytes.subarray(end + 8);
  const node = json.nodes.find(n => n.name === name);
  const primitive = json.meshes[node.mesh].primitives[0];
  function array(index, type, size) {
    const accessor = json.accessors[index], view = json.bufferViews[accessor.bufferView];
    if (accessor.componentType !== type || view.byteStride) throw new Error("Unexpected layout for " + name);
    const buffer = type === 5123 ? Uint16Array : Float32Array;
    return new buffer(data.buffer, data.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), accessor.count * size);
  }
  const positions = array(primitive.attributes.POSITION, 5126, 3);
  const indices = Uint32Array.from(array(primitive.indices, 5123, 1));
  const [reduced, error] = MeshoptSimplifier.simplify(indices, positions, 3, target * 3, .003, ["Permissive"]);
  if (reduced.length >= indices.length) throw new Error("No reduction for " + name);
  const packed = Buffer.from(Uint16Array.from(reduced).buffer);
  const extras = primitive.extras ??= {};
  const id = extras.kordiLodIndex ?? json.accessors.length;
  const view = json.accessors[id]?.bufferView ?? json.bufferViews.length;
  if (id < json.accessors.length && (view !== json.bufferViews.length - 1 || id !== json.accessors.length - 1)) {
    throw new Error("Expected LOD at end of file");
  }
  const offset = json.bufferViews[view]?.byteOffset ?? data.length;
  extras.kordiLodIndex = id;
  json.accessors[id] = { bufferView: view, componentType: 5123, count: reduced.length, type: "SCALAR" };
  json.bufferViews[view] = { buffer: 0, byteOffset: offset, byteLength: packed.length, target: 34963 };
  const binary = Buffer.concat([data.subarray(0, offset), packed, Buffer.alloc((-packed.length) & 3)]);
  json.buffers[0].byteLength = binary.length;
  const text = Buffer.from(JSON.stringify(json));
  const header = Buffer.from(bytes.subarray(0, 20));
  const bin = Buffer.from(bytes.subarray(end, end + 8));
  const padded = (text.length + 3) & ~3;
  header.writeUInt32LE(28 + padded + binary.length, 8);
  header.writeUInt32LE(padded, 12);
  bin.writeUInt32LE(binary.length, 0);
  writeFileSync(path, Buffer.concat([header, text, Buffer.alloc(padded - text.length, 32), bin, binary]));
  console.log(file, indices.length / 3, "->", reduced.length / 3, "triangles, relative error", error);
}
