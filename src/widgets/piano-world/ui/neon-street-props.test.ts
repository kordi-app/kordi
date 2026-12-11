import { readFileSync } from "node:fs";
import { Box3, Matrix4, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { NEON_SHOPS } from "../engine/neon-city";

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

it("fits the Blender storefronts to their playable roofs with origin-aligned luminous meshes", async () => {
  const asset = new URL("../../../../public/world/models/neon-architecture.glb", import.meta.url);
  const bytes = Uint8Array.from(readFileSync(asset)).buffer;
  const { scene } = await new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(bytes, "", ok, fail));
  for (const { kind, w, h, d } of NEON_SHOPS) {
    const shell = scene.getObjectByName(`${kind}Shell`) as Mesh;
    const bounds = new Box3().setFromObject(shell);
    expect(bounds.min.y).toBeCloseTo(0);
    expect(bounds.max.y).toBeGreaterThanOrEqual(h);
    expect(bounds.max.x).toBeCloseTo(w / 2, 0);
    expect(bounds.min.z).toBeCloseTo(-d / 2, 0);
  }
  for (const kind of [...NEON_SHOPS.map(({ kind }) => kind), "pylon"]) {
    for (const finish of ["Shell", "Light"]) {
      const mesh = scene.getObjectByName(kind + finish) as Mesh;
      expect(mesh).toBeInstanceOf(Mesh);
      expect(mesh.matrix.equals(new Matrix4())).toBe(true);
      expect(mesh.geometry.hasAttribute("color")).toBe(true);
    }
  }
});
