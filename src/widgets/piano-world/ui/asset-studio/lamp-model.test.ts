import { Box3, Color, type Mesh, type MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { buildLamp, disposeLamp } from "./lamp-model";
import { LAMP_COLORS, LAMP_PRESETS, parseLampRecipe, serializeLampRecipe } from "./lamp-recipe";

describe("streetlamp workshop recipes", () => {
  it("round-trips both presets as portable versioned data", () => {
    for (const preset of Object.values(LAMP_PRESETS)) {
      expect(parseLampRecipe(serializeLampRecipe(preset))).toEqual(preset);
    }
  });

  it("rejects malformed recipes and does not retain arbitrary URLs or metadata", () => {
    for (const bad of [{ height: -1 }, { reach: 999 }, { arms: 6 }, { version: 3 }, { color: "__proto__" }, { lit: "true" }]) {
      expect(parseLampRecipe(JSON.stringify({ ...LAMP_PRESETS.hall, ...bad }))).toBeNull();
    }
    expect(parseLampRecipe("broken JSON")).toBeNull();
    expect(parseLampRecipe(" ".repeat(17_000))).toBeNull();
    expect(parseLampRecipe(JSON.stringify({ ...LAMP_PRESETS.neon, url: "https://example.invalid/asset" }))).toEqual(LAMP_PRESETS.neon);
  });
});

describe("streetlamp generation", () => {
  it("generates grounded, correctly sized geometry with distinct fixtures for both presets", () => {
    const hall = buildLamp(LAMP_PRESETS.hall);
    const neon = buildLamp(LAMP_PRESETS.neon);
    try {
      for (const [lamp, recipe] of [[hall, LAMP_PRESETS.hall], [neon, LAMP_PRESETS.neon]] as const) {
        const bounds = new Box3().setFromObject(lamp);
        expect(bounds.min.y).toBeCloseTo(0, 5);
        expect(bounds.max.y).toBeCloseTo(recipe.height, 5);
        expect(lamp.userData.lampRecipe).toEqual(recipe);
        expect(lamp.children.filter((child) => child.name.startsWith("Arm "))).toHaveLength(recipe.arms);
      }
      expect(hall.getObjectByName("Frosted lantern glass")).toBeDefined();
      expect(neon.getObjectByName("Blade upper housing")).toBeDefined();
    } finally {
      disposeLamp(hall);
      disposeLamp(neon);
    }
  });

  it("rebuilds the fixture at the chosen reach and carries the light color and switch state", () => {
    const model = buildLamp({ ...LAMP_PRESETS.hall, reach: 1.4, shade: "blade", arms: 2, color: "pink", lit: false });
    try {
      const left = model.getObjectByName("Shade 2")!.getObjectByName("Linear diffuser") as Mesh;
      expect(left.position.x).toBeCloseTo(-1.46, 4);
      const material = left.material as MeshStandardMaterial;
      expect(material.emissive.getHex()).toBe(new Color(LAMP_COLORS.pink).getHex());
      expect(material.emissiveIntensity).toBe(0);
    } finally { disposeLamp(model); }
  });
});
