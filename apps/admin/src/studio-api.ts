export const STUDIO_BRIDGE = "http://127.0.0.1:6010/__studio/ai/";
export const STUDIO_PREVIEW_PATH = "/api/admin/studio/preview";
export const GLB_TYPE = "model/gltf-binary";
export const MAX_PREVIEW_BYTES = 4 * 1024 * 1024;
export const isStudioRevision = (value: string) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export const isStudioFilename = (value: string) =>
  /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,95}\.glb$/iu.test(value);

export type StudioModel = { revision: string; file: string; bytes: number; publishedAt: string };
export type StudioState = { snapshot: StudioModel | null; root: boolean };

export function studioState(value: unknown): StudioState {
  if (!value || typeof value !== "object") throw new Error("Invalid studio state");
  const { snapshot, root } = value as Partial<StudioState>;
  if (typeof root !== "boolean") throw new Error("Invalid studio state");
  if (snapshot == null) return { snapshot: null, root };
  if (typeof snapshot.revision !== "string" || !isStudioRevision(snapshot.revision) ||
    typeof snapshot.file !== "string" || typeof snapshot.bytes !== "number" ||
    typeof snapshot.publishedAt !== "string") throw new Error("Invalid studio model");
  return { snapshot, root };
}
