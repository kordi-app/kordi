import { Float32BufferAttribute, type BufferGeometry } from "three";
import type { Fish } from "../../lib/neon-fishing";

/** Two fixed shapes blend into a traveling wave without rewriting geometry every frame. */
export function addSwimTargets(geometry: BufferGeometry, id: Fish) {
  const position = geometry.getAttribute("position");
  if (!position?.count) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const span = Math.max(0.001, bounds.max.x - bounds.min.x);
  const height = Math.max(0.001, bounds.max.y - bounds.min.y);
  const width = Math.max(0.001, Math.abs(bounds.min.z), Math.abs(bounds.max.z));
  const sin = new Float32Array(position.count * 3);
  const cos = new Float32Array(position.count * 3);
  const wings = id === "stingray" || id === "mantaRay" || id === "flyingfish";
  const longBody = id === "needlefish" || id === "oarfish" || id === "morayEel";

  for (let i = 0; i < position.count; i++) {
    const tail = (bounds.max.x - position.getX(i)) / span;
    const low = (bounds.max.y - position.getY(i)) / height;
    const edge = Math.abs(position.getZ(i)) / width;
    const reach = wings ? edge : id === "seahorse" ? low : tail;
    const strength = wings ? 0.21 : longBody ? 0.19 : 0.15;
    const delay = reach * 2.4 + (wings ? tail * 1.7 : 0);
    const magnitude = strength * reach * reach;
    const channel = i * 3 + (wings ? 1 : 2);
    sin[channel] = magnitude * Math.cos(delay);
    cos[channel] = -magnitude * Math.sin(delay);
  }

  geometry.morphAttributes.position = [new Float32BufferAttribute(sin, 3), new Float32BufferAttribute(cos, 3)];
  geometry.morphTargetsRelative = true;
  geometry.computeBoundingSphere();
}
