import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { ACCESSORY_IDS, HAT_IDS } from "../model/catalog";
import { TAILOR_STOCK } from "../model/tailor";

const wardrobe = ["kordi", ...HAT_IDS, ...ACCESSORY_IDS, ...Object.values(TAILOR_STOCK).flat()];

describe.each(wardrobe)("Blender wardrobe %s", (id) => {
  it("loads only the intended piece at Kordi's original wear scale", async () => {
    const asset = new URL(`../../../../public/world/wardrobe/${id}.glb`, import.meta.url);
    const bytes = Uint8Array.from(readFileSync(asset)).buffer;
    expect(bytes.byteLength).toBeLessThan(1_500_000);
    const { scene, scenes } = await new GLTFLoader().parseAsync(bytes, "");
    expect(scenes).toHaveLength(1);
    const meshNames: string[] = [];
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      expect(object.name.startsWith(id + "_")).toBe(true);
      expect(object.geometry.getAttribute("position").count).toBeGreaterThan(10);
      meshNames.push(object.name.slice(id.length + 1));
    });
    const bounds = new Box3().setFromObject(scene);
    expect(bounds.min.x).toBeGreaterThan(-1.25);
    expect(bounds.max.x).toBeLessThan(1.25);
    expect(bounds.min.y).toBeGreaterThan(-0.5);
    expect(bounds.max.y).toBeLessThan(2.1);
    if (id === "kordi") {
      expect(new Set(meshNames)).toEqual(new Set(["Body", "Mitten", "Boot"]));
    } else {
      expect(meshNames.some((name) => name.startsWith("Stitch") || name.startsWith("Engraving"))).toBe(true);
      if ((TAILOR_STOCK.garment as readonly string[]).includes(id)) {
        expect(meshNames).toContain("Cloth");
        if (id !== "cloud-cape" && id !== "aurora-mantle") expect(meshNames).toContain("Sleeve");
      }
    }
  });
});
