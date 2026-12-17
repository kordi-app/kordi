import { readFileSync } from "node:fs";
import { Mesh } from "three";
import { expect, it } from "vitest";
import { HallModelLoader, reducedGeometry } from "./hall-model-loader";

it.each(["piano-tabby", "hall-falls"])("keeps %s full geometry and shares attributes with its proxy", async file => {
  const bytes = readFileSync(new URL("../../../../public/world/models/" + file + ".glb", import.meta.url));
  const { scene } = await new HallModelLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  const meshes: Mesh[] = [];
  scene.traverse(o => { if (o instanceof Mesh && reducedGeometry(o.geometry)) meshes.push(o); });
  expect(meshes).toHaveLength(1);
  const full = meshes[0].geometry;
  const low = reducedGeometry(full)!;
  expect(full.index!.count / 3).toBe(file === "piano-tabby" ? 36696 : 35150);
  expect(low.index!.count).toBeGreaterThan(0);
  expect(low.index!.count).toBeLessThan(full.index!.count / 2);
  expect(low.index!.array.every(i => i < full.attributes.position.count)).toBe(true);
  for (const [name, attribute] of Object.entries(full.attributes)) expect(low.attributes[name]).toBe(attribute);
  if (file === "piano-tabby") expect(low.getAttribute("skinWeight")).toBeDefined();
});
