import { disposeGeneratedModel, encodeModel } from "./model-export";
import { buildPropObject } from "./prop-model";
import type { PropRecipe } from "./prop-recipe";

export async function exportProp(recipe: PropRecipe) {
  const model = buildPropObject(recipe);
  try {
    return await encodeModel(model);
  } finally {
    disposeGeneratedModel(model);
  }
}
