import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SPECIES } from "../../../lib/fishing-catalog";
import { GIANT_CATCH_MODELS, buildFishModel } from "./specimen";
import { fitForHands } from "./caught-specimen";

describe.each(SPECIES)("specimen %s", (fish) => {
  it("builds a centered, colored mesh for the catch and specimen views", () => {
    const model = buildFishModel(fish);
    try {
      model.computeBoundingBox();
      const center = model.boundingBox!.getCenter(new Vector3());
      const size = model.boundingBox!.getSize(new Vector3());
      const position = model.getAttribute("position");
      expect(center.length()).toBeLessThan(1e-6);
      expect([size.x, size.y, size.z].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      expect(model.getAttribute("color").count).toBe(position.count);
      expect(model.getAttribute("normal").count).toBe(position.count);
      expect(model.index!.count).toBeGreaterThan(0);
      expect(model.index!.count % 3).toBe(0);
      expect(model.index!.array.every((index) => index < position.count)).toBe(true);
    } finally {
      model.dispose();
    }
  });

  it("ships a WebP poster for use without WebGL", () => {
    const asset = new URL(`../../../../../../public/world/fish/${fish}.webp`, import.meta.url);
    const header = readFileSync(asset);
    expect(header.toString("ascii", 0, 4)).toBe("RIFF");
    expect(header.toString("ascii", 8, 12)).toBe("WEBP");
  });

  it("loads the species' colored 3D catch into a two-hand grip", async () => {
    const file = new URL(`../../../../../../public/world/fish/models/${fish}.glb`, import.meta.url);
    const bytes = Uint8Array.from(readFileSync(file)).buffer;
    const { scene, scenes } = await new GLTFLoader().parseAsync(bytes, "");
    expect(scenes).toHaveLength(1);
    expect(scene.children).toHaveLength(1);
    const mesh = scene.getObjectByName(fish);
    expect(mesh).toBeInstanceOf(Mesh);
    if (!(mesh instanceof Mesh)) throw new Error(fish);
    expect(mesh.geometry.hasAttribute("color")).toBe(true);
    const position = mesh.geometry.getAttribute("position");
    expect(mesh.morphTargetDictionary).toEqual({ TailSweep: 0, FinFlex: 1 });
    expect(mesh.geometry.morphTargetsRelative).toBe(true);
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    if (GIANT_CATCH_MODELS.has(fish)) {
      expect(mesh.geometry.morphAttributes.normal).toHaveLength(2);
    }
    const { grip, geometry } = fitForHands(fish, mesh.geometry);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    expect(grip.palmSpan).toBeLessThan(bounds.max.x);
    expect(grip.belly).toBeLessThan(bounds.max.y);
    expect(grip.depth).toBeCloseTo(bounds.max.z);
    expect(grip.mouth.every(Number.isFinite)).toBe(true);
    if (GIANT_CATCH_MODELS.has(fish)) expect(grip.effort).toBeGreaterThan(0.8);
    for (const offsets of geometry.morphAttributes.position!) {
      expect(offsets.count).toBe(position.count);
      const delta = new Vector3();
      let farthest = 0;
      for (let i = 0; i < offsets.count; i++) {
        farthest = Math.max(farthest, delta.fromBufferAttribute(offsets, i).length());
      }
      expect(farthest).toBeGreaterThan(0.001);
      expect(farthest).toBeLessThan(0.45);
    }
    geometry.dispose();
    mesh.material.dispose();
  });
});

it("preserves the distinct proportions of the manta, sunfish and oarfish", () => {
  const extent = (fish: "mantaRay" | "oceanSunfish" | "oarfish") => {
    const geometry = buildFishModel(fish);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    geometry.dispose();
    return size;
  };
  const manta = extent("mantaRay");
  expect(manta.z).toBeGreaterThan(manta.x * 1.25);
  const sunfish = extent("oceanSunfish");
  expect(sunfish.y).toBeGreaterThan(sunfish.x * 1.4);
  const oarfish = extent("oarfish");
  expect(oarfish.x).toBeGreaterThan(oarfish.z * 7);
});
