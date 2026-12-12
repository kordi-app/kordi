import { expect, it } from "vitest";
import { createShadowLayer, SHADOW_CAP } from "./shadow-material";

it("packs shadow attributes into one upload without overwriting neighbouring fish", () => {
  const { geometry, material, marks, opacity, form, swimStyle, data } = createShadowLayer();
  try {
    for (const name of ["fishMark", "fishOpacity", "fishForm", "fishSwim", "fishPhase"]) {
      const attribute = geometry.getAttribute(name);
      expect(attribute.count).toBe(SHADOW_CAP);
      expect("data" in attribute && attribute.data === data).toBe(true);
    }
    const last = SHADOW_CAP - 1;
    marks.setXY(last, 2, -.125);
    opacity.setX(last, .75);
    form.setX(last, 11);
    swimStyle.setX(last, 4);
    expect([marks.getX(last), marks.getY(last), opacity.getX(last), form.getX(last), swimStyle.getX(last)])
      .toEqual([2, -.125, .75, 11, 4]);
    expect(swimStyle.getX(last - 1)).toBe(0);
  } finally {
    geometry.dispose();
    material.dispose();
  }
});
