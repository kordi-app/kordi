export const MAX_GLB_BYTES = 24 * 1024 * 1024;

/**
 * Only embedded GLB 2.0 files can be opened, published or passed to Blender.
 * @param {Uint8Array} bytes
 */
export function inspectGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || bytes.length > MAX_GLB_BYTES || view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.length) {
    throw new Error("Expected a GLB 2.0 file up to 24 MB.");
  }
  const jsonSize = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || !jsonSize || jsonSize % 4 !== 0 || 20 + jsonSize > bytes.length) {
    throw new Error("The GLB metadata chunk is invalid.");
  }
  const model = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonSize)).trim());
  if (model?.asset?.version !== "2.0" || !Array.isArray(model.meshes) || !model.meshes.length) {
    throw new Error("The GLB has no meshes to preview.");
  }
  for (const source of [...(model.buffers ?? []), ...(model.images ?? [])]) {
    if (source.uri !== undefined && (typeof source.uri !== "string" || !source.uri.startsWith("data:"))) {
      throw new Error("Embed buffers and textures in the GLB before publishing it.");
    }
  }
}
