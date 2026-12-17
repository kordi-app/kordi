import { HALL_FRONT_PIER, HALL_PIER, HALL_PIERS, type HallPier } from "./hall-pier";
import type { Solid } from "./terrain";

const top = 0.067;

function edges(pier: HallPier) {
  const outward = Math.sign(pier.z - pier.approachZ);
  return {
    left: pier.x - pier.width / 2, right: pier.x + pier.width / 2,
    platformLeft: pier.x - pier.platformWidth / 2, platformRight: pier.x + pier.platformWidth / 2,
    platformZ: pier.z + pier.platformStart * outward, tipZ: pier.z + pier.tip * outward,
  };
}

export const HALL_PIER_EDGES = edges(HALL_PIER);
export const HALL_FRONT_PIER_EDGES = edges(HALL_FRONT_PIER);

const boards = HALL_PIERS.flatMap(pier => {
  const { platformZ, tipZ } = edges(pier);
  return [
    { shape: "box" as const, x: pier.x, z: (pier.approachZ + platformZ) / 2, w: pier.width, d: Math.abs(pier.approachZ - platformZ) },
    { shape: "box" as const, x: pier.x, z: (platformZ + tipZ) / 2, w: pier.platformWidth, d: Math.abs(platformZ - tipZ) },
  ];
});

export function onHallPierDeck(x: number, z: number, margin = 0) {
  return boards.some(deck => Math.abs(x - deck.x) <= deck.w / 2 + margin && Math.abs(z - deck.z) <= deck.d / 2 + margin);
}

export const HALL_PIER_SOLIDS: readonly Solid[] = [
  // Keep the beach, planks and ropes in one camera plane at either pier.
  ...boards.map(foot => ({ foot, bottom: -0.25, top, cameraFloor: 0 })),
  ...HALL_PIERS.flatMap(pier => {
    const { platformZ, tipZ } = edges(pier);
    const rails: Solid[] = [];
    for (const side of [-1, 1]) {
      for (const [start, end, width] of [[pier.approachZ, platformZ, pier.width], [platformZ, tipZ, pier.platformWidth]]) {
        rails.push({ foot: { shape: "box", x: pier.x + side * (width / 2 - 0.12), z: (start + end) / 2,
          w: 0.09, d: Math.abs(end - start) - 0.2 }, bottom: top, top: 0.68, cameraFloor: 0 });
      }
      const width = (pier.platformWidth - pier.width) / 2;
      rails.push({ foot: { shape: "box", x: pier.x + side * (pier.width + width) / 2,
        z: platformZ, w: width, d: 0.09 }, bottom: top, top: 0.68, cameraFloor: 0 });
    }
    return rails;
  }),
  ...HALL_PIERS.map((pier): Solid => ({
    foot: { shape: "box", x: pier.x + Math.sin(pier.angle) * pier.rackOffset, z: pier.z, w: 0.41, d: 1.66 },
    bottom: top, top: 2.1,
  })),
];
