import { Box3, Matrix4, Vector3, type Group, type InstancedMesh, type Vector3Like } from "three";
import { wheelCentre } from "../../engine/citadel";
import { buildTerrain, type Solid, type Terrain } from "../../engine/terrain";

// The position is shared by World and its mounted citadel. Keep cameras
// independent when multiple previews are open, and release the grid on exit.
const scenery = new WeakMap<Vector3Like, Terrain>();

export function keepScenery(player: Vector3Like) {
  return scenery.get(player);
}

export function trackKeepScenery(player: Vector3Like, group: Group) {
  const solids: Solid[] = [];
  const bounds = new Box3();
  const transform = new Matrix4();
  const size = new Vector3();
  const centre = new Vector3();
  // Compile the fixed architecture once. Sampling the nearby grid keeps
  // thousands of instanced meshes out of the camera's per-frame work.
  for (const child of group.children) {
    const mesh = child as InstancedMesh;
    if (!mesh.isInstancedMesh || !mesh.castShadow) continue;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const local = geometry.boundingBox!;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      bounds.copy(local).applyMatrix4(transform);
      bounds.getSize(size);
      // Include the sills of the planters and desks even below eye level.
      // Thin floor inlays still block the view from a flight below them.
      const inlay = geometry.type === "CylinderGeometry" && Math.min(size.x, size.z) > 2.4;
      if (bounds.max.y < 0 || (!inlay && size.y < 0.09) || (size.y < 1.15 && Math.max(size.x, size.z) < 0.3)) continue;
      // Thin diagonal ropes have oversized bounds. Keep horizontal trim
      // under the eaves when its local vertical axis has real thickness.
      if (!inlay && size.y < 0.6 && Math.min(size.x, size.z) > 2.4 && Math.abs(transform.elements[5]) < 0.09) continue;
      if (Math.abs(transform.determinant()) < size.x * size.y * size.z * 0.08) continue;
      bounds.getCenter(centre);
      const foot = geometry.type === "CylinderGeometry"
        ? { shape: "circle" as const, x: centre.x, z: centre.z, r: size.x / 2 }
        : { shape: "box" as const, x: centre.x, z: centre.z, w: size.x, d: size.z };
      solids.push({ foot, bottom: bounds.min.y, top: bounds.max.y });
    }
  }
  // Cover the moving blades across a complete turn to avoid camera pulses.
  const [x, y, z] = wheelCentre;
  solids.push({ foot: { shape: "box", x, z, w: 8.7, d: 2 }, bottom: y - 4.35, top: y + 4.35 });
  scenery.set(player, buildTerrain(solids, 3));
  return () => { scenery.delete(player); };
}
