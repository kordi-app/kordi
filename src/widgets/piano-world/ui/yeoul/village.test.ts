import { readFileSync } from "node:fs";
import { Box3, Mesh } from "three";
import { expect, it } from "vitest";
import { HallModelLoader } from "../hall-model-loader";

it("keeps the mill clear of the stone bridge through a full turn", async () => {
  const bytes = readFileSync(new URL("../../../../../public/world/models/yeoul.glb", import.meta.url));
  const { scene } = await new HallModelLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  const wheel = scene.getObjectByName("Wheel") as Mesh;
  const bridge = new Box3().setFromObject(scene.getObjectByName("Bridge")!, true);
  const mill = new Box3().setFromObject(scene.getObjectByName("Millrace")!, true);

  // The furthest vertex traces the outermost circle, including between animation frames.
  const vertices = wheel.geometry.getAttribute("position");
  let radius = 0;
  for (let i = 0; i < vertices.count; i++) {
    radius = Math.max(radius, Math.hypot(vertices.getX(i), vertices.getY(i)));
  }
  expect(bridge.min.x - (wheel.position.x + radius)).toBeGreaterThan(0.4);
  expect(bridge.min.x - mill.max.x).toBeGreaterThan(0.4);
  expect(mill.containsPoint(wheel.position)).toBe(true);
  expect(wheel.position.y - radius).toBeLessThan(-0.11);
});
