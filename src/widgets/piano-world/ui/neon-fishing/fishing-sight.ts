import { createContext } from "react";
import { Ray, Vector3, type Box3, type Vector3Like } from "three";

function createSightLine() {
  return { ray: new Ray(), distanceSquared: 0 };
}

/** Camera-to-subject lines for the angler and, when present, the float. */
export function createFishingSight() {
  return {
    active: false,
    angler: createSightLine(),
    float: createSightLine(),
    hasFloat: false,
  };
}

type FishingSight = ReturnType<typeof createFishingSight>;
type SightLine = ReturnType<typeof createSightLine>;

export const FishingSightContext = createContext<FishingSight | null>(null);

function aim(line: SightLine, eye: Vector3, target: Vector3Like) {
  line.ray.origin.copy(eye);
  line.ray.direction.copy(target).sub(eye);
  line.distanceSquared = line.ray.direction.lengthSq();
  line.ray.direction.normalize();
}

export function updateFishingSight(sight: FishingSight, eye: Vector3, angler: Vector3Like, float: Vector3Like | null) {
  sight.active = true;
  aim(sight.angler, eye, angler);
  sight.hasFloat = float !== null;
  if (float) aim(sight.float, eye, float);
}

function blocks(line: SightLine, bounds: Box3, hit: Vector3) {
  if (line.distanceSquared === 0) return false;
  if (bounds.containsPoint(line.ray.origin)) return true;
  return line.ray.intersectBox(bounds, hit) !== null && line.ray.origin.distanceToSquared(hit) < line.distanceSquared;
}

export function blocksFishingSight(sight: FishingSight, bounds: Box3, hit: Vector3) {
  return sight.active && (blocks(sight.angler, bounds, hit) || (sight.hasFloat && blocks(sight.float, bounds, hit)));
}
