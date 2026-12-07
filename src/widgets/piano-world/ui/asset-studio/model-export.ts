import type { BufferGeometry, Material, Mesh, Object3D } from "three";

export async function encodeModel(model: Object3D) {
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const result = await new GLTFExporter().parseAsync(model, { binary: true });
  if (!(result instanceof ArrayBuffer)) throw new Error("Expected a binary GLB");
  return new Blob([result], { type: "model/gltf-binary" });
}

export function disposeGeneratedModel(model: Object3D) {
  const materials = new Set<Material>(), geometries = new Set<BufferGeometry>();
  model.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
