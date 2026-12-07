import { Box3, Euler, InstancedMesh, MathUtils, Matrix4, Quaternion, Sphere, Vector3, type Object3D } from "three";

export type XYZ = [number, number, number];
export type Transform = { position: XYZ; rotation: XYZ; scale: XYZ };
export type Selection = { id: string; instance?: number };
export type NodeRow = { id: string; label: string; path: string; depth: number; instances: number };
export type Framing = { center: XYZ; radius: number };

export function fitDistance(radius: number, fov: number, aspect: number) {
  const vertical = MathUtils.degToRad(fov) / 2;
  const horizontal = Math.atan(Math.tan(vertical) * Math.max(0.01, aspect));
  return 1.06 * radius / Math.sin(Math.min(vertical, horizontal));
}

type Edit = { node: Object3D; selection: Selection; initial: Transform; value: Transform };
const keyOf = ({ id, instance }: Selection) => `${id}:${instance ?? "object"}`;
const vector = new Vector3();
const scale = new Vector3();
const rotation = new Euler();
const quaternion = new Quaternion();
const matrix = new Matrix4();
const world = new Matrix4();
const box = new Box3();
const sphere = new Sphere();

function read(node: Object3D, instance: number | undefined): Transform {
  if (node instanceof InstancedMesh && instance !== undefined) {
    node.getMatrixAt(instance, matrix);
    matrix.decompose(vector, quaternion, scale);
    rotation.setFromQuaternion(quaternion, node.rotation.order);
  } else {
    vector.copy(node.position);
    rotation.copy(node.rotation);
    scale.copy(node.scale);
  }
  return {
    position: vector.toArray(),
    rotation: [rotation.x, rotation.y, rotation.z].map(MathUtils.radToDeg) as XYZ,
    scale: scale.toArray(),
  };
}

function write(node: Object3D, instance: number | undefined, value: Transform) {
  const radians = value.rotation.map(MathUtils.degToRad) as XYZ;
  if (node instanceof InstancedMesh && instance !== undefined) {
    const next = matrix.compose(vector.set(...value.position), quaternion.setFromEuler(rotation.set(...radians, node.rotation.order)), scale.set(...value.scale));
    node.getMatrixAt(instance, world);
    if (!next.equals(world)) {
      node.setMatrixAt(instance, next);
      node.instanceMatrix.needsUpdate = true;
      node.boundingBox = null;
      node.boundingSphere = null;
    }
  } else {
    node.position.set(...value.position);
    node.rotation.set(...radians, node.rotation.order);
    node.scale.set(...value.scale);
    node.updateMatrix();
  }
}

function label(node: Object3D, index: number) {
  if (node.name) return node.name;
  const geometry = (node as Object3D & { geometry?: { type: string } }).geometry;
  return `${geometry?.type.replace(/Geometry$/, "") || node.type} ${index + 1}`;
}

/** Handles only the studio's own render tree, never a live game object or account. */
export class SceneEditor {
  private objects = new Map<string, Object3D>();
  private edits = new Map<string, Edit>();
  private signature = "";

  scan(root: Object3D) {
    const index = new Map<string, Object3D>();
    const rows: NodeRow[] = [];
    const visit = (node: Object3D, depth: number, path: string, i: number) => {
      const name = label(node, i);
      const next = path ? `${path} / ${name}` : name;
      index.set(node.uuid, node);
      rows.push({ id: node.uuid, label: name, path: next, depth, instances: node instanceof InstancedMesh ? node.count : 0 });
      node.children.forEach((child, offset) => visit(child, depth + 1, next, offset));
    };
    visit(root, 0, "", 0);
    const updated = rows.map(({ id, instances }) => `${id}:${instances}`).join(" ");
    if (updated === this.signature) return null;
    this.signature = updated;
    this.objects = index;
    for (const [key, edit] of this.edits) if (!index.has(edit.selection.id)) this.edits.delete(key);
    return rows;
  }

  object(selection: Selection) {
    return this.objects.get(selection.id);
  }

  values(selection: Selection) {
    const node = this.object(selection);
    return node ? read(node, selection.instance) : null;
  }

  set(selection: Selection, value: Transform) {
    const node = this.object(selection);
    if (!node) return;
    const key = keyOf(selection);
    this.edits.set(key, { node, selection, initial: this.edits.get(key)?.initial ?? read(node, selection.instance), value });
    write(node, selection.instance, value);
  }

  reset(selection: Selection) {
    const key = keyOf(selection);
    const edit = this.edits.get(key);
    if (!edit) return;
    write(edit.node, selection.instance, edit.initial);
    this.edits.delete(key);
  }

  apply() {
    // Apply after game animation callbacks so an actively edited transform does not drift.
    this.edits.forEach(({ node, selection, value }) => write(node, selection.instance, value));
  }

  bounds(selection: Selection, out: Box3) {
    const node = this.object(selection);
    if (!node) return out.makeEmpty();
    node.updateWorldMatrix(true, true);
    if (node instanceof InstancedMesh && selection.instance !== undefined) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      node.getMatrixAt(selection.instance, matrix);
      return node.geometry.boundingBox
        ? out.copy(node.geometry.boundingBox).applyMatrix4(world.multiplyMatrices(node.matrixWorld, matrix))
        : out.makeEmpty();
    }
    return out.setFromObject(node);
  }

  frame(selection: Selection): Framing | null {
    if (this.bounds(selection, box).isEmpty()) return null;
    box.getBoundingSphere(sphere);
    if (!Number.isFinite(sphere.radius)) return null;
    return { center: sphere.center.toArray(), radius: Math.max(0.2, sphere.radius) };
  }
}
