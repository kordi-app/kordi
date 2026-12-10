import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SPECIES } from "../../../lib/fishing-catalog";
import { buildFishModel } from "./specimen";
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
    const { scene } = await new GLTFLoader().parseAsync(bytes, "");
    const mesh = scene.getObjectByName(fish);
    expect(mesh).toBeInstanceOf(Mesh);
    if (!(mesh instanceof Mesh)) throw new Error(fish);
    expect(mesh.geometry.hasAttribute("color")).toBe(true);
    const source = buildFishModel(fish);
    const position = mesh.geometry.getAttribute("position");
    // Changing a sculpt must also update its catch asset.
    expect(position.count).toBe(source.attributes.position.count);
    expect(mesh.geometry.index?.count).toBe(source.index?.count);
    for (let i = 0; i < position.count; i += 53) {
      expect(position.getX(i)).toBe(source.attributes.position.getX(i));
      expect(position.getY(i)).toBe(source.attributes.position.getY(i));
      expect(position.getZ(i)).toBe(source.attributes.position.getZ(i));
    }
    source.dispose();
    const { grip, geometry } = fitForHands(fish, mesh.geometry);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    expect(grip.palmSpan).toBeLessThan(bounds.max.x);
    expect(grip.belly).toBeLessThan(bounds.max.y);
    expect(grip.depth).toBeCloseTo(bounds.max.z);
    expect(grip.mouth.every(Number.isFinite)).toBe(true);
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
