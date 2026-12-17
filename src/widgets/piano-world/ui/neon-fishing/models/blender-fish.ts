import { Mesh, type BufferGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";
import type { Fish } from "../../../lib/fishing-catalog";

type BlenderFish = {
  geometry: BufferGeometry;
  sweep?: number;
  finFlex?: number;
};
const assets = new Map<string, Promise<BlenderFish | null>>();

/** The catch and the catalogue use the same Blender asset. Keep its basis unposed. */
export function loadBlenderFish(fish: Fish, url = `/world/fish/models/${fish}.glb`) {
  let asset = assets.get(url);
  if (!asset) {
    asset = new GLTFLoader().loadAsync(url).then(({ scene }) => {
      const object = scene.getObjectByName(fish);
      if (!(object instanceof Mesh)) return null;
      markModel(object.geometry, `fish/models/${fish}.glb`);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
      return {
        geometry: object.geometry,
        sweep: object.morphTargetDictionary?.TailSweep,
        finFlex: object.morphTargetDictionary?.FinFlex,
      };
    }).catch(() => null);
    assets.set(url, asset);
  }
  return asset;
}
