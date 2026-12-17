import { Box3, Group, InstancedMesh, Mesh, Points, Vector3, type Camera, type Material, type Scene, type Vector3Like, type WebGLRenderer } from "three";

/** Start after the first draw and the initial replacement of fallback meshes. */
export class HallShaderWarmup {
  private frames = 0;
  private readonly pending: (Mesh | Points)[] = [];

  step(gl: WebGLRenderer, scene: Scene, camera: Camera) {
    if (++this.frames === 7) {
      // The sea can be hidden at spawn. Include hidden leaves, but skip
      // materials already rendered and groups containing lights or subtrees.
      const seen = new Set<Material>();
      scene.traverse((object) => {
        if (!(object instanceof Mesh || object instanceof Points) || object.children.length) return;
        const { material } = object;
        if (Array.isArray(material) || !material.visible || seen.has(material) || gl.properties.has(material)) return;
        seen.add(material);
        this.pending.push(object);
      });
    }
    if (!this.pending.length) return;
    // compileAsync submits synchronously before polling the driver. Limit the
    // submission, and borrow references without reparenting the live meshes.
    const batch = new Group();
    while (this.pending.length && batch.children.length < 10) {
      const object = this.pending.pop()!;
      if (object.parent && !gl.properties.has(object.material)) batch.children.push(object);
    }
    if (batch.children.length) void gl.compileAsync(batch, camera, scene);
  }
}

/** Reuse a sun map between animation ticks. Follow steps, jumps and warps immediately. */
export class HallSunShadow {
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
