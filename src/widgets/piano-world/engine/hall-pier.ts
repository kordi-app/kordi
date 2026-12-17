import { WORLD_CONTRACT } from "./world-contract";

/** The deck mesh faces local +X. Both the physics and the mesh use the same
 * axis-aligned path from the shore to the centre of the platform. */
function boardwalk(id: keyof typeof WORLD_CONTRACT.piers) {
  const pier = WORLD_CONTRACT.piers[id];
  const dx = pier.x - pier.approachX, dz = pier.z - pier.approachZ;
  const outX = Math.sign(dx), outZ = Math.sign(dz);
  return { ...pier, id, outX, outZ, length: Math.hypot(dx, dz), angle: Math.atan2(-outZ, outX),
    rackOffset: pier.platformWidth / 2 - .26, deep: id.startsWith("deep") };
}

export const HALL_PIER = boardwalk("north");
export const HALL_FRONT_PIER = boardwalk("front");
export const DEEP_PIERS = [boardwalk("deepNorth"), boardwalk("deepFront"), boardwalk("deepEast"), boardwalk("deepWest")] as const;
export const HALL_PIERS = [HALL_PIER, HALL_FRONT_PIER, ...DEEP_PIERS] as const;
export type HallPier = (typeof HALL_PIERS)[number];
