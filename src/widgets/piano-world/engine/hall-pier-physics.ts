import { HALL_FRONT_PIER, HALL_PIER, HALL_PIERS, type HallPier } from "./hall-pier";
import type { Solid } from "./terrain";

const top = .067;

function edges(pier: HallPier) {
  return {
    left: pier.x - pier.width / 2, right: pier.x + pier.width / 2,
    platformLeft: pier.x - pier.platformWidth / 2, platformRight: pier.x + pier.platformWidth / 2,
    platformZ: pier.z + pier.platformStart * pier.outZ, tipZ: pier.z + pier.tip * pier.outZ,
  };
}

export const HALL_PIER_EDGES = edges(HALL_PIER);
export const HALL_FRONT_PIER_EDGES = edges(HALL_FRONT_PIER);

/** Negative margin keeps the entire player on the planks. A positive one
 * leaves enough clearance for swimming fish beside the deck. */
export function onHallPierDeck(x: number, z: number, margin = 0) {
  for (const pier of HALL_PIERS) {
    const along = (x - pier.x) * pier.outX + (z - pier.z) * pier.outZ;
    if (along < -pier.length - margin || along > pier.tip + margin) continue;
    const across = pier.outX ? z - pier.z : x - pier.x;
    const width = along >= pier.platformStart - margin ? pier.platformWidth : pier.width;
    if (Math.abs(across) <= width / 2 + margin) return true;
  }
  return false;
}

export const HALL_PIER_SOLIDS: readonly Solid[] = HALL_PIERS.flatMap(pier => {
  const { outX, outZ, tip, platformStart, platformWidth, width } = pier;
  function box(along: number, across: number, length: number, breadth: number) {
    return { shape: "box" as const, x: pier.x + outX * along - outZ * across,
      z: pier.z + outZ * along + outX * across, w: outX ? length : breadth, d: outX ? breadth : length };
  }
  const solids: Solid[] = [];
  for (const [start, end, span] of [[-pier.length, platformStart, width], [platformStart, tip, platformWidth]]) {
    const centre = (start + end) / 2;
    solids.push({ foot: box(centre, 0, end - start, span), bottom: -.25, top, cameraFloor: 0 });
    for (const side of [-1, 1]) {
      solids.push({ foot: box(centre, side * (span / 2 - .12), end - start - .2, .09),
        bottom: top, top: .68, cameraFloor: 0 });
    }
  }
  for (const side of [-1, 1]) {
    solids.push({ foot: box(platformStart, side * (width + platformWidth) / 4, .09, (platformWidth - width) / 2),
      bottom: top, top: .68, cameraFloor: 0 });
  }
  solids.push({ foot: box(0, pier.rackOffset, 1.66, .41), bottom: top, top: 2.1 });
  return solids;
});
