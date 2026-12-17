import { Group, PerspectiveCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { createHunt } from "../../engine/meadow-hunt";
import { REGIONS } from "../../engine/regions";
import { buildEffects } from "./effects";

it("keeps a foreground slime's name off the player and restores it when the camera turns", () => {
  // Only the sprite positions matter here. Skip rasterising glyphs in Node.
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
  try {
    const camera = new PerspectiveCamera(50, 1.5);
    const player = new Vector3(0, 0, 0);
    const effects = buildEffects(new Group(), false);
    const fight = createHunt();
    const label = effects.label();
    label.visible = true;
    const offset = new Vector3(...REGIONS.meadow.camera);
    for (const side of [1, -1]) {
      camera.position.set(0, offset.y, side * offset.z);
      camera.lookAt(0, 0.6, -1.2 * side);
      camera.updateMatrixWorld();
      label.position.set(0, 1.96, 1.62);
      effects.step(fight, player, 1 / 60, camera);
      const center = label.position.clone().project(camera).y;
      if (side === 1) {
        expect(center).toBeLessThan(new Vector3(0, 0, 1.62).project(camera).y);
      } else {
        expect(center).toBeGreaterThan(new Vector3(0, 2, 0).project(camera).y);
        expect(label.position.y).toBeCloseTo(1.96);
      }
    }
    effects.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
