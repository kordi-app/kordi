import { Box3, Frustum, Matrix4, type Color, type InstancedMesh } from "three";

export type TreeCell = {
  matrix: Matrix4;
  bounds: Box3;
  leaf: Color;
  trunk: Color;
  hidden: boolean;
  detailed: boolean;
  detailedShadow: boolean;
  inRange: boolean;
};

type Level = "detailed" | "detailedShadow";

/** Keep the full model in its original range. On the way out, wait a few
 * metres before switching back so a small step cannot flip an entire tree. */
export function treeDetail(distanceSq: number, range: number, wasDetailed: boolean) {
  return distanceSq < (range + (wasDetailed ? 3 : 0)) ** 2;
}

/** Three culls before it uploads instance buffers. The sun gets its own
 * meshes because the main render list is built before the shadow pass.
 * The mirror also has separate buffers so a stationary view can reuse
 * both lists instead of overwriting the same buffers twice per reflection. */
export function treeBatch(cells: TreeCell[], level: Level, high: boolean, inspect = false) {
  const bark = { current: null as InstancedMesh | null };
  const foliage = { current: null as InstancedMesh | null };
  const last = new Frustum();
  const transform = new Matrix4();
  const box = new Box3();
  const indices = new Int32Array(cells.length).fill(-1);
  let cached = false;
  let count = 0;

  function intersects(this: InstancedMesh, view: Parameters<InstancedMesh["intersectsFrustum"]>[0]) {
    const trunk = bark.current, leaves = foliage.current;
    if (!trunk || !leaves) return false;
    // Studio shares one pair between the sun and the orbit camera. Keep
    // its complete list stable between those two passes.
    if (cached && inspect) return count > 0;
    if (cached && view instanceof Frustum && transform.equals(this.matrixWorld) &&
      last.planes.every((plane, i) => plane.equals(view.planes[i]))) return count > 0;
    cached = view instanceof Frustum;
    if (view instanceof Frustum) last.copy(view);
    transform.copy(this.matrixWorld);

    let next = 0, first = cells.length, lastChanged = -1;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (cell.hidden || !cell.inRange || cell[level] !== high ||
        (!inspect && !view.intersectsBox(box.copy(cell.bounds).applyMatrix4(transform)))) continue;
      if (indices[next] !== i) {
        first = Math.min(first, next);
        lastChanged = next;
        indices[next] = i;
        trunk.setMatrixAt(next, cell.matrix);
        leaves.setMatrixAt(next, cell.matrix);
        if (level === "detailed") {
          trunk.setColorAt(next, cell.trunk);
          leaves.setColorAt(next, cell.leaf);
        }
      }
      next++;
    }
    count = trunk.count = leaves.count = next;
    if (lastChanged >= first) {
      for (const attr of [trunk.instanceMatrix, leaves.instanceMatrix, trunk.instanceColor, leaves.instanceColor]) {
        if (!attr) continue;
        attr.clearUpdateRanges();
        attr.addUpdateRange(first * attr.itemSize, (lastChanged - first + 1) * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    return next > 0;
  }

  return { bark, foliage, intersects, invalidate() { cached = false; } };
}
