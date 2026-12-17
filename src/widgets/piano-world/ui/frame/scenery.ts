import { Box3, InstancedMesh, Vector3, type Mesh, type Vector3Like } from "three";

// Layer zero is shared by the world, mirror and sun. Layer one is only
// enabled on the hall shadow camera for geometry used exclusively as casters.
export const SUN_ONLY = 1 << 1;

/** Reuse a sun map between animation ticks. Follow steps, jumps and warps immediately. */
export class SunShadowBudget {
  private last = -Infinity;
  private readonly centre = new Vector3();

  update(now: number, position: Vector3Like) {
    if (now >= this.last && now - this.last < .032 && this.centre.distanceToSquared(position) < .03 ** 2) return false;
    this.last = now;
    this.centre.copy(position);
    return true;
  }
}

const worldBox = new Box3();

/** Long banks and wide stands often pass the sphere test even from behind
 * the camera. Test their tighter bounds separately for each render pass. */
export function intersectsScenery(this: Mesh, frustum: Parameters<Mesh["intersectsFrustum"]>[0]) {
  if (!frustum.intersectsObject(this)) return false;
  const source = this instanceof InstancedMesh ? this : this.geometry;
  if (!source.boundingBox) source.computeBoundingBox();
  return frustum.intersectsBox(worldBox.copy(source.boundingBox!).applyMatrix4(this.matrixWorld));
}
