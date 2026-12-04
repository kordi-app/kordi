import { HALL_FRONT_PIER, HALL_PIER, HALL_PIERS, type HallPier } from "./hall-pier";
import type { Solid } from "./terrain";

const top = 0.067;

function edges(pier: HallPier) {
  const outward = Math.sign(pier.z - pier.approachZ);
  return { left: pier.x - pier.width / 2, right: pier.x + pier.width / 2, tipZ: pier.z + 2.4 * outward };
}

export const HALL_PIER_EDGES = edges(HALL_PIER);
export const HALL_FRONT_PIER_EDGES = edges(HALL_FRONT_PIER);

const boards = HALL_PIERS.map(pier => {
  const { tipZ } = edges(pier);
  return { shape: "box" as const, x: pier.x, z: (pier.approachZ + tipZ) / 2, w: pier.width,
    d: Math.abs(pier.approachZ - tipZ) };
});

export function onHallPierDeck(x: number, z: number) {
  return boards.some(deck => Math.abs(x - deck.x) <= deck.w / 2 && Math.abs(z - deck.z) <= deck.d / 2);
}

export const HALL_PIER_SOLIDS: readonly Solid[] = [
  ...boards.map(foot => ({ foot, bottom: -0.25, top })),
  ...HALL_PIERS.map((pier): Solid => ({
    foot: { shape: "box", x: pier.x + Math.sin(pier.angle) * 1.025, z: pier.z, w: 0.41, d: 1.66 },
    bottom: top, top: 2.1,
  })),
];
