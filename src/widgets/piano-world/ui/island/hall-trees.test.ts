import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";

it("exports the rooted Blender trees with tinted near and lighter distance canopies", async () => {
  const asset = new URL("../../../../../public/world/models/hall-trees.glb", import.meta.url);
  const bytes = Uint8Array.from(readFileSync(asset)).buffer;
  const { scene } = await new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(bytes, "", ok, fail));
  const mesh = (name: string) => {
    const object = scene.getObjectByName(name);
    expect(object).toBeInstanceOf(Mesh);
    const m = object as Mesh;
    expect(m.geometry.hasAttribute("color")).toBe(true);
    return m;
  };
  const triangleCount = ({ geometry }: Mesh) => (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  for (const species of ["Oak", "Pine"]) {
    const bark = mesh(`${species}_Bark`);
    const near = mesh(`${species}_Canopy`);
    const low = mesh(`${species}_Canopy_Low`);
    expect(new Box3().setFromObject(bark).min.y).toBeLessThan(0);
    const highBox = new Box3().setFromObject(near);
    const lowBox = new Box3().setFromObject(low);
    expect(highBox.max.y).toBeGreaterThan(5);
    expect(Math.abs(highBox.max.y - lowBox.max.y)).toBeLessThan(0.42);
    expect(triangleCount(low)).toBeLessThan(triangleCount(near) / 2);
    expect(triangleCount(near)).toBeLessThan(6500);
  }
});
