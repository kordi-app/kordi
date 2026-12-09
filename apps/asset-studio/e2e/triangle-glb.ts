export function triangleGlb() {
  const vertices = Buffer.alloc(36);
  [-0.5, 0, 0, 0.5, 0, 0, 0, 0.8, 0].forEach((value, i) => vertices.writeFloatLE(value, i * 4));
  const source = JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [1, 0.1, 0.03, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-0.5, 0, 0], max: [0.5, 0.8, 0] }],
    bufferViews: [{ buffer: 0, byteLength: vertices.length, target: 34962 }], buffers: [{ byteLength: vertices.length }],
  });
  const json = Buffer.from(source.padEnd(Math.ceil(Buffer.byteLength(source) / 4) * 4));
  const output = Buffer.alloc(28 + json.length + vertices.length);
  output.write("glTF");
  output.writeUInt32LE(2, 4);
  output.writeUInt32LE(output.length, 8);
  output.writeUInt32LE(json.length, 12);
  output.writeUInt32LE(0x4e4f534a, 16);
  json.copy(output, 20);
  output.writeUInt32LE(vertices.length, 20 + json.length);
  output.writeUInt32LE(0x004e4942, 24 + json.length);
  vertices.copy(output, 28 + json.length);
  return output;
}
