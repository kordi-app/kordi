import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { ACCESSORY_IDS, HAT_IDS, PET_IDS } from "../model/catalog";
import { TAILOR_STOCK } from "../model/tailor";

const wardrobe = ["kordi", ...HAT_IDS, ...ACCESSORY_IDS, ...Object.values(TAILOR_STOCK).flat()];

it("ships a distinct transparent wardrobe thumbnail for every catalogue item", () => {
  const items = [...HAT_IDS, ...ACCESSORY_IDS, ...PET_IDS];
  const pictures = items.map(id => {
    const bytes = readFileSync(new URL(`../../../../public/world/wardrobe/icons/${id}.webp`, import.meta.url));
    expect(bytes.toString("ascii", 8, 16)).toBe("WEBPVP8X");
    expect(bytes[20] & 16).toBe(16);
    return bytes.toString("base64");
  });
  expect(new Set(pictures).size).toBe(items.length);
});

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

it("loads a single swept flame with the Blender heat gradient", async () => {
  const url = new URL("../../../../public/world/wardrobe/crown-fire.glb", import.meta.url);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(url)).buffer, "");
  expect(scene.children).toHaveLength(1);
  const flame = scene.getObjectByName("CrownFire") as Mesh;
  const colors = flame.geometry.getAttribute("color");
  expect(colors.count).toBe(flame.geometry.getAttribute("position").count);
  const green = Array.from({ length: colors.count }, (_, i) => colors.getY(i));
  expect(Math.max(...green) - Math.min(...green)).toBeGreaterThan(.7);
  const box = new Box3().setFromObject(flame);
  expect(box.min.y).toBeCloseTo(0);
  expect(box.max.y).toBeCloseTo(.272);
});
