import type { BufferAttribute, InstancedMesh } from "three";

function uploadPrefix(attribute: BufferAttribute, count: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

// Both meadow batches write their live instances contiguously from slot zero.
export function showInstances(mesh: InstancedMesh, count: number) {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  uploadPrefix(mesh.instanceMatrix, count);
  if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, count);
}
