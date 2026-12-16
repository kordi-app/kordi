import { Frustum, Matrix4, Quaternion, Vector3, type Camera, type Color, type InstancedMesh } from "three";

/** A little slack for wind, the next step and the gap between visibility checks. */
export class MeadowView {
  readonly frustum = new Frustum();
  private readonly projection = new Matrix4();
  private readonly view = new Matrix4();
  private readonly eye = new Vector3(Infinity, Infinity, Infinity);
  private readonly rotation = new Quaternion();

  refresh(camera: Camera, margin: number) {
    if (this.eye.distanceToSquared(camera.position) < .5 ** 2 &&
      Math.abs(this.rotation.dot(camera.quaternion)) > .99998 &&
      this.projection.equals(camera.projectionMatrix)) return false;
    camera.updateMatrixWorld();
    this.eye.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    this.projection.copy(camera.projectionMatrix);
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(this.projection, camera.matrixWorldInverse));
    this.expand(margin);
    return true;
  }

  expand(margin: number) {
    for (const plane of this.frustum.planes) plane.constant += margin;
  }
}

export type PlantInstance = { centre: Vector3; matrix: Matrix4; color: Color };

/** Pack the visible prefix only. A second mesh can share the placement (stems and petals). */
export function fillMeadow(
  plants: readonly PlantInstance[], view: Frustum | null, mesh: InstancedMesh, stems?: InstancedMesh,
) {
  let count = 0;
  for (const plant of plants) {
    if (view && !view.containsPoint(plant.centre)) continue;
    mesh.setMatrixAt(count, plant.matrix);
    mesh.setColorAt(count, plant.color);
    stems?.setMatrixAt(count, plant.matrix);
    count++;
  }
  upload(mesh, count);
  if (stems) upload(stems, count);
}

function upload(mesh: InstancedMesh, count: number) {
  mesh.visible = count > 0;
  mesh.count = count;
  if (!count) return;
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!attribute) continue;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
