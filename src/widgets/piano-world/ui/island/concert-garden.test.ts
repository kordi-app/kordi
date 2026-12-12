import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";

it("keeps coloured garden and piano relief meshes at their instancing origins", async () => {
  const url = new URL("../../../../../public/world/models/concert-garden.glb", import.meta.url);
  const data = Uint8Array.from(readFileSync(url));
  expect(data.byteLength).toBeLessThan(512 * 1024);
  const { scene } = await new GLTFLoader().parseAsync(data.buffer, "");
  for (const name of ["Lyre", "Parterre"]) {
    const part = scene.getObjectByName(name) as Mesh;
    expect(part).toBeInstanceOf(Mesh);
    expect(part.geometry.hasAttribute("color")).toBe(true);
    expect(part.position.length()).toBeCloseTo(0);
    const box = new Box3().setFromObject(part);
    expect(box.max.x - box.min.x).toBeGreaterThan(5);
    expect(box.max.x - box.min.x).toBeLessThan(8);
  }
});
