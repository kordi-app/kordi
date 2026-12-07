import { buildLamp, disposeLamp } from "./lamp-model";
import type { LampRecipe } from "./lamp-recipe";
import { encodeModel } from "./model-export";

export async function exportLamp(recipe: LampRecipe): Promise<Blob> {
  const model = buildLamp(recipe);
  try {
    return await encodeModel(model);
  } finally {
    disposeLamp(model);
  }
}
