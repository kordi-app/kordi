import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { VENUE_MODEL_PARTS } from "./music-venue-assets";
import { WAYPOINT_MESHES } from "./waypoint-decor";

const files = [
  ...Object.entries(VENUE_MODEL_PARTS).map(([region, parts]) => [`music-${region}.glb`, parts] as const),
  ["world-waypoints.glb", WAYPOINT_MESHES],
] as const;
for (const [file, parts] of files) {
  it(`loads the grounded Blender geometry in ${file}`, async () => {
    const asset = new URL(`../../../../public/world/models/${file}`, import.meta.url);
    const data = Uint8Array.from(readFileSync(asset)).buffer;
    expect(data.byteLength).toBeLessThan(990_000);
    const { scene } = await new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(data, "", ok, fail));
    expect(scene.children).toHaveLength(parts.length);
    for (const name of parts) {
      const object = scene.getObjectByName(name);
      expect(object).toBeInstanceOf(Mesh);
      const mesh = object as Mesh;
      expect(mesh.geometry.hasAttribute("color")).toBe(true);
      expect(mesh.position.length()).toBeCloseTo(0);
      expect(new Box3().setFromObject(mesh).max.y).toBeGreaterThan(0);
    }
  });
}
