import { Box3, MathUtils, Matrix4, Mesh, Vector3, type BufferGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { FishingMotion } from "@/entities/character";
import { SHADOW_PROFILES } from "../../../fishing-water";
import type { Fish } from "../../../lib/fishing-catalog";

type HeldSpecimen = { geometry: BufferGeometry; grip: NonNullable<FishingMotion["catchGrip"]> };
const prepared = new Map<Fish, Promise<HeldSpecimen>>();

/** Fit the actual specimen to the arms. Flat fish bank to show their wings and dorsal markings. */
export function fitForHands(fish: Fish, geometry: BufferGeometry): HeldSpecimen {
  geometry.computeBoundingBox();
  const mouth = new Vector3(geometry.boundingBox!.max.x, 0, 0);
  const bank = fish === "mantaRay" ? [0.74, 1.05]
    : fish === "stingray" ? [0.70, 0.38]
    : fish === "crayfish" || fish === "halibut" ? [0.76, 0.14]
    : fish === "hammerhead" ? [0.38, 0.13]
    : [0.12, 0.10];
  const rotation = new Matrix4().makeRotationX(bank[0]).multiply(new Matrix4().makeRotationY(bank[1]));
  geometry.applyMatrix4(rotation);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox as Box3;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const natural = MathUtils.clamp(SHADOW_PROFILES[fish][1] * 0.79, 0.54, 2.15);
  const scale = Math.min(natural / Math.max(size.x, size.y, size.z), 0.76 / size.y, 0.92 / size.z);
  geometry.translate(-center.x, -center.y, -center.z).scale(scale, scale, scale);
  size.multiplyScalar(scale);
  mouth.applyMatrix4(rotation).sub(center).multiplyScalar(scale);
  return {
    geometry,
    grip: {
      mouth: [mouth.x, mouth.y, mouth.z],
      palmSpan: MathUtils.clamp(size.x * 0.255, 0.105, 0.405),
      belly: Math.min(size.y * 0.35, 0.21),
      depth: size.z * 0.5,
    },
  };
}

async function loadSpecimen(fish: Fish) {
  const url = `/world/fish/models/${fish}.glb`;
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    const model = gltf.scene.getObjectByName(fish);
    if (!(model instanceof Mesh)) throw new Error(`Missing fish mesh in ${url}`);
    const materials = Array.isArray(model.material) ? model.material : [model.material];
    materials.forEach(material => material.dispose());
    return fitForHands(fish, model.geometry);
  } catch {
    // The catalogue's source sculpt is also available when the asset request fails.
    const { buildFishModel } = await import("./specimen");
    return fitForHands(fish, buildFishModel(fish));
  }
}

export function prepareCaughtSpecimen(fish: Fish) {
  let specimen = prepared.get(fish);
  if (!specimen) {
    specimen = loadSpecimen(fish);
    prepared.set(fish, specimen);
  }
  return specimen;
}
