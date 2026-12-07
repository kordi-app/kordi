import { readFileSync } from "node:fs";
import { Box3, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";

it("loads the five ground-aligned Blender props with emissive signage", async () => {
  const asset = new URL("../../../../public/world/models/neon-street.glb", import.meta.url);
  const bytes = Uint8Array.from(readFileSync(asset)).buffer;
  const { scene } = await new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(bytes, "", ok, fail));
  const names = ["neonDispatch", "neonArcade", "neonNoodles", "neonRecords", "neonPier"];
  expect(scene.children.map(({ name }) => name)).toEqual(names);
  for (const name of names) {
    const prop = scene.getObjectByName(name)!;
    const bounds = new Box3().setFromObject(prop);
    expect(prop.position.length()).toBe(0);
    expect(bounds.min.y).toBeCloseTo(0, 2);
    expect(bounds.max.y).toBeGreaterThan(1);
    expect(bounds.min.x).toBeGreaterThan(-1);
    expect(bounds.max.x).toBeLessThan(1);
    expect(prop.children.some((mesh) => mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial &&
      mesh.material.emissive.getHex() > 0)).toBe(true);
  }
});
