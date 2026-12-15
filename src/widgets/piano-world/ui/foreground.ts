import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { Plane, Vector3, type Material, type Mesh, type Group } from "three";

export const Foreground = createContext<Plane[] | null>(null);

export function createForeground() {
  return [new Plane(new Vector3(0, 0, -1), 1000), new Plane(new Vector3(0, -1, 0), 1000)];
}

// Limit the foreground only on architecture. Keep the floor, the player's
// feet, other players and the camera projection in the same world space.
export function updateForeground(planes: Plane[], eye: Vector3, look: Vector3, feet: number, near: number) {
  const [front, floor] = planes;
  front.normal.subVectors(look, eye).normalize();
  front.constant = -front.normal.dot(eye) - near;
  floor.constant = feet + 0.03;
}

export function useForeground(model?: unknown) {
  const root = useRef<Group>(null);
  const planes = useContext(Foreground);
  useLayoutEffect(() => {
    if (!planes) return;
    const materials = new Set<Material>();
    root.current?.traverse((node) => {
      const material = (node as Mesh).material;
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) materials.add(m);
    });
    for (const m of materials) {
      m.clippingPlanes = planes;
      m.clipIntersection = true;
    }
    return () => {
      for (const m of materials) {
        m.clippingPlanes = null;
        m.clipIntersection = false;
      }
    };
  }, [planes, model]);
  return root;
}
