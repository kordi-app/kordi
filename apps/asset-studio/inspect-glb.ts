export const MAX_GLB_BYTES = 24 * 1024 * 1024;

/** Accept a GLB 2.0 binary with embedded geometry and textures, not a scene that fetches other URLs. */
export function inspectGlb(bytes: Buffer) {
  if (bytes.length < 20 || bytes.length > MAX_GLB_BYTES || bytes.toString("ascii", 0, 4) !== "glTF" ||
    bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error("Expected a GLB 2.0 file up to 24 MB.");
  }
  const jsonSize = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || !jsonSize || jsonSize % 4 !== 0 || 20 + jsonSize > bytes.length) {
    throw new Error("The GLB metadata chunk is invalid.");
  }
  const model = JSON.parse(bytes.toString("utf8", 20, 20 + jsonSize).trim());
  if (model?.asset?.version !== "2.0" || !model.meshes?.length) throw new Error("The GLB has no meshes to preview.");
  for (const source of [...(model.buffers ?? []), ...(model.images ?? [])]) {
    if (source.uri !== undefined && (typeof source.uri !== "string" || !source.uri.startsWith("data:"))) {
      throw new Error("Embed buffers and textures in the GLB before publishing it.");
    }
  }
}
