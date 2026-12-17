import type { BufferGeometry } from "three";

type ModelSource = { path: string; lod?: "high" | "low" };

/** Store the public path on the geometry so clones and instanced draws keep their origin. */
export function markModel(geometry: BufferGeometry, path: string, lod?: ModelSource["lod"]) {
  geometry.userData.kordiSource = { path, lod };
}

export function modelSource(geometry: BufferGeometry): ModelSource | undefined {
  return geometry.userData.kordiSource;
}
