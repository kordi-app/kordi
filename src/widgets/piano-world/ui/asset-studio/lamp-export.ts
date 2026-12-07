import { buildLamp, disposeLamp } from "./lamp-model";
import type { LampRecipe } from "./lamp-recipe";

export async function exportLamp(recipe: LampRecipe): Promise<Blob> {
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const model = buildLamp(recipe);
  try {
    const result = await new GLTFExporter().parseAsync(model, { binary: true });
    if (!(result instanceof ArrayBuffer)) throw new Error("Expected a binary GLB");
    return new Blob([result], { type: "model/gltf-binary" });
  } finally {
    disposeLamp(model);
  }
}
