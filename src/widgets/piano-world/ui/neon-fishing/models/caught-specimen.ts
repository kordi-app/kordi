import { Box3, MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import type { FishingMotion } from "@/entities/character";
import { SHADOW_PROFILES } from "../../../fishing-water";
import type { Fish } from "../../../lib/fishing-catalog";
import { loadBlenderFish } from "./blender-fish";

type HeldSpecimen = {
  geometry: BufferGeometry;
  grip: NonNullable<FishingMotion["catchGrip"]>;
  sweep?: number;
  finFlex?: number;
};
const prepared = new Map<Fish, Promise<HeldSpecimen>>();
const GIANT_EFFORT: Partial<Record<Fish, number>> = { hammerhead: 0.86, mantaRay: 0.81, whaleShark: 1 };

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
  // The Blender shape keys are relative deltas. Rotate them with the fish,
  // but don't move their origin when the base geometry is centered.
  for (const positions of geometry.morphAttributes.position ?? []) positions.applyMatrix4(rotation);
  for (const normals of geometry.morphAttributes.normal ?? []) normals.applyMatrix4(rotation);
  geometry.applyMatrix4(rotation);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox as Box3;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const natural = MathUtils.clamp(SHADOW_PROFILES[fish][1] * 0.79, 0.54, 2.15);
  const scale = Math.min(natural / Math.max(size.x, size.y, size.z), 0.76 / size.y, 0.92 / size.z);
  geometry.translate(-center.x, -center.y, -center.z);
  const scaleDeltas = new Matrix4().makeScale(scale, scale, scale);
  for (const positions of geometry.morphAttributes.position ?? []) positions.applyMatrix4(scaleDeltas);
  geometry.scale(scale, scale, scale);
  size.multiplyScalar(scale);
  mouth.applyMatrix4(rotation).sub(center).multiplyScalar(scale);
  return {
    geometry,
    grip: {
      mouth: [mouth.x, mouth.y, mouth.z],
      palmSpan: MathUtils.clamp(size.x * 0.255, 0.105, 0.405),
      belly: Math.min(size.y * 0.35, 0.21),
      depth: size.z * 0.5,
      effort: GIANT_EFFORT[fish] ?? 0.77 * MathUtils.smoothstep(Math.cbrt(size.x * size.y * size.z), 0.34, 0.9),
    },
  };
}

async function loadSpecimen(fish: Fish) {
  const model = await loadBlenderFish(fish);
  if (model) {
    return {
      ...fitForHands(fish, model.geometry.clone()),
      sweep: model.sweep,
      finFlex: model.finFlex,
    };
  }
  // The catalogue's procedural source stays available when the asset request fails.
  const { buildFishModel } = await import("./specimen");
  return fitForHands(fish, buildFishModel(fish));
}

export function prepareCaughtSpecimen(fish: Fish) {
  let specimen = prepared.get(fish);
  if (!specimen) {
    specimen = loadSpecimen(fish);
    prepared.set(fish, specimen);
  }
  return specimen;
}
