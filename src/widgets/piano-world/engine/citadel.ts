import { createLift, LIFT } from "./falls-lift";
import type { Solid } from "./terrain";
import { WORLD_CONTRACT } from "./world-contract";

export const KEEP = WORLD_CONTRACT.citadel;
export const freight = { ...LIFT, ...KEEP.lift };
// Both directions use the same epoch as WorldLobby.liftAt. A rider or a
// late join cannot reset the platform or send it back to the other floor.
export function freightTrip(ms: number) {
  const leg = freight.durationMs + freight.dwellMs;
  const index = Math.floor(ms / leg);
  return { startedAt: index * leg, toTop: index % 2 === 0 };
}
export const cargo = createLift(freight, freightTrip);
export const citadelSolids: Solid[] = [];
export type Style = "court" | "canal" | "roof" | "wood" | "garden" | "tower" | "iron";
export interface Block {
  x: number;
  z: number;
  top: number;
  w: number;
  d: number;
  h: number;
  style: Style;
}
export const paving: Block[] = [];
export const masonry: Block[] = [];
// Only continuous walls enclose the camera. A post, railing or lintel can
// block the player without changing the framing.
export const cameraWalls: Block[] = [];
export const flights: { treads: Block[]; railCount: number; dx: number; dz: number }[] = [];
export const turrets: { x: number; z: number; base: number; r: number; height: number; cap: number }[] = [];

function solid(b: Block): Solid {
  const { x, z, w, d, top, h } = b;
  const s: Solid = { foot: { shape: "box", x, z, w, d }, top, bottom: top - h };
  citadelSolids.push(s);
  return s;
}
function block(x1: number, x2: number, z1: number, z2: number, top: number, h: number, style: Style): Block {
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: x2 - x1, d: z2 - z1, top, h, style };
}
function deck(x1: number, x2: number, z1: number, z2: number, y: number, style: Style = "court") {
  const b = block(x1, x2, z1, z2, y, 0.56, style);
  paving.push(b);
  solid(b).platform = true;
}
function wall(x: number, z: number, w: number, d: number, y: number, h: number, style: Style = "tower") {
  const b = { x, z, w, d, top: y + h, h, style };
  masonry.push(b);
  solid(b);
  return b;
}
function structuralWall(...args: Parameters<typeof wall>) {
  cameraWalls.push(wall(...args));
}
function tower(x: number, z: number, base: number, r: number, height: number, cap: number) {
  turrets.push({ x, z, base, r, height, cap });
  citadelSolids.push({ foot: { shape: "circle", x, z, r: r + 0.25 }, bottom: base, top: base + height + cap });
}

// The same treads feed the renderer, horizontal collision, and continuous foot height.
function steps(x: number, z: number, y: number, dx: number, dz: number, rise: number, width = 5, openTop = 0) {
  const railCount = rise * 4 - openTop;
  const treads: Block[] = [];
  for (let i = 0; i < rise * 4; i++) {
    const at = (i + 0.5) * 0.5;
    const t: Block = {
      x: x + dx * at,
      z: z + dz * at,
      w: dx ? 0.5 : width,
      d: dz ? 0.5 : width,
      top: y + (i + 1) / 4,
      h: 0.5,
      style: "court",
    };
    treads.push(t);
    solid(t).stair = { dx, dz, rise: 0.25, run: 0.5 };
    if (i >= railCount) continue;
    // End the rail at its visible post so it does not protrude into a turn.
    const length = i === 0 || i === railCount - 1 ? 0.18 : 0.5;
    for (const side of [-1, 1]) {
      const rail = {
        ...t,
        x: t.x + (side * dz * width) / 2,
        z: t.z + (side * dx * width) / 2,
        w: dx ? length : 0.12,
        d: dz ? length : 0.12,
        top: t.top + 0.91,
        h: 1.15,
      };
      solid(rail).cameraContactOnly = true;
    }
  }
  flights.push({ treads, railCount, dx, dz });
}

const foot = { shape: "circle", x: freight.x, z: freight.z, r: freight.radius } as const;
citadelSolids.push({
  foot, platform: true,
  get top() {
    return cargo.fallsLift.y;
  },
  get bottom() {
    return cargo.fallsLift.y - 0.31;
  },
  get oneWay() {
    return cargo.fallsLift.direction < 0;
  },
});

export const wheelCentre: [number, number, number] = [24, 4, 27];
export const freightPosts = [freight.x - 2.12, freight.x + 2.12];
export const pathLamps = [
  [-38.5, 20, 34.2],
  [-51, 26, 9],
  [-46.6, 26, -17.6],
  [-40.1, 32, -9.5],
  [5.8, 12, 23],
  [0.64, 12, 25.7],
  [9, 45, -31.5],
  [-26, 52, -44],
  [18, 60, -43],
  [24, 60, -43],
] as const;
export const dockLamps = [
  [-9, 6, -15.35],
  [-8.2, 6, -15.25],
  [-7.35, 6, -15.35],
  [13.6, 6, -11.8],
  [22.45, 6, -7],
  [32.65, 0, 9],
  [32.65, 0, 15],
  [15, 22, -14],
  [15.7, 22, -14],
] as const;
for (const x of freightPosts) {
  citadelSolids.push({ foot: { shape: "circle", x, z: freight.z, r: 0.26 }, bottom: 11, top: 55 });
}
for (const [x, y, z] of pathLamps) {
  citadelSolids.push({ foot: { shape: "circle", x, z, r: 0.26 }, bottom: y, top: y + 2.16 });
}
for (const [x, y, z] of dockLamps) {
  citadelSolids.push({ foot: { shape: "circle", x, z, r: 0.16 }, bottom: y, top: y + 2.69 });
}

// Keep the original thresholds on the quays. Extend the rooms behind them
// and carry the roof on piers so adjacent bays share a walkable aisle.
export interface Bay {
  x: number;
  y: number;
  z: number;
  face: number;
  style: Style;
  depth: number;
  deskZ: number;
  next: boolean;
}
export const bays: Bay[] = [];
export const galleryRise = 1.2;
function gallery(x: number, entranceZ: number, y: number, count: number, face: number, style: Style, depth = 12) {
  const half = depth / 2;
  const z = entranceZ - face * half;
  const rear = z - face * half;
  const height = 4.7 + galleryRise;
  for (let i = 0; i < count; i++) {
    const cx = x + i * 6;
    const next = i < count - 1;
    const deskZ = rear + face * (depth === 6 ? 1.06 : 1.46);
    deck(cx - 3, cx + 3, z - half, z + half, y, style);
    bays.push({ x: cx, z, y, face, style, depth, deskZ, next });
    structuralWall(cx, rear + face * 0.2, 6, 0.4, y, height, style);
    if (i === 0) structuralWall(cx - 2.87, z, 0.26, depth - 0.4, y, height, style);
    if (next) {
      for (const end of [entranceZ - face * 0.48, rear + face * 0.8])
        wall(cx + 3, end, 0.64, 0.96, y, height, style);
      wall(cx + 3, z, 0.42, depth, y + 4.85, height - 4.85, "wood");
    } else {
      structuralWall(cx + 2.87, z, 0.26, depth - 0.4, y, height, style);
    }
    for (const side of [-1, 1]) wall(cx + side * 2.5, entranceZ - face * 0.36, 1, 0.38, y, height, style);
    wall(cx, entranceZ - face * 0.36, 4, 0.38, y + 4.85, height - 4.85, style);
    wall(cx, z, 6, depth, y + 4.68 + galleryRise, 0.25, "roof");
    const stretch = depth / 6;
    for (const side of [-1, 1])
      for (let tile = 0; tile < 5; tile++) {
        const ridge = y + galleryRise + 5.88 - 0.28 * tile;
        const slab = solid({
          x: cx,
          z: z + side * (0.4 + tile * 0.68) * stretch,
          w: 6,
          d: 0.72 * stretch,
          top: ridge,
          h: 0.24,
          style: "roof",
        });
        slab.stair = { dx: 0, dz: -side, rise: 0.28, run: 0.68 * stretch };
      }
    wall(cx - 1.54, deskZ, 1.8, 1.1, y, 1.1, "wood");
  }
}
// Apertures are measured on the world axis along a wall.
type Side = "north" | "south" | "east" | "west";
type Opening = [centre: number, width: number, sill?: number, height?: number];
export interface Chamber {
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  y: number;
  ceiling: number;
  roof: "pitched" | "flat";
}
export const chambers: Chamber[] = [];
export const portals: { x: number; y: number; z: number; w: number; h: number; acrossZ: boolean }[] = [];
function chamber(
  x1: number,
  x2: number,
  z1: number,
  z2: number,
  y: number,
  ceiling: number,
  doors: Partial<Record<Side, Opening[]>>,
  style: Style = "tower",
  roof: Chamber["roof"] = "pitched",
) {
  chambers.push({ x1, x2, z1, z2, y, ceiling, roof });
  wall((x1 + x2) / 2, (z1 + z2) / 2, x2 - x1 + 1, z2 - z1 + 1, ceiling, 0.55, style);
  for (const side of ["north", "south", "east", "west"] as const) {
    const acrossZ = side === "east" || side === "west";
    const fixed = { north: z1, south: z2, west: x1, east: x2 }[side];
    const piece = (a: number, b: number, low: number, high: number) => {
      if (b <= a || high <= low) return;
      const at = (a + b) / 2;
      structuralWall(
        acrossZ ? fixed : at,
        acrossZ ? at : fixed,
        acrossZ ? 0.6 : b - a,
        acrossZ ? b - a : 0.6,
        low,
        high - low,
        style,
      );
    };
    let cursor = (acrossZ ? z1 : x1) - 0.3;
    for (const [centre, width, sill = y, height = 5] of doors[side] ?? []) {
      const start = centre - width / 2;
      const end = centre + width / 2;
      piece(cursor, start, y, ceiling);
      piece(start, end, y, sill);
      piece(start, end, sill + height, ceiling);
      portals.push({ x: acrossZ ? fixed : centre, z: acrossZ ? centre : fixed, y: sill, w: width, h: height, acrossZ });
      cursor = end;
    }
    piece(cursor, (acrossZ ? z2 : x2) + 0.3, y, ceiling);
  }
}

// SOUTH. Salt store turns the arriving player west. Leave the south-facing
// return arch clear through to the hall portal at (0, 55).
deck(-16, 12, 33, 57, 12);
deck(-16, 8, 25, 33, 12);
deck(-12, 8, 7, 16.5, 12);
deck(-12, -3.5, 16.5, 21.5, 12);
deck(1.5, 8, 16.5, 21.5, 12);
deck(-12, 8, 21.5, 25, 12);
export const well = { x: -1, z: 19, r: 2.5 };
citadelSolids.push({ foot: { shape: "circle", ...well }, bottom: -4, top: 13 });
structuralWall(3, 39, 15, 12, 12, 13);
structuralWall(-12, 44, 1, 11, 12, 8);
structuralWall(-12, 30, 1, 8, 12, 9);
structuralWall(-6, 24.5, 12, 1, 12, 10);
structuralWall(7, 29, 1, 8, 12, 5);
wall(-8, 32.8, 7.5, 1.3, 17, 4);
wall(0, 55.4, 8.2, 1.4, 22, 2);
for (const side of [-1, 1]) wall(side * 4.55, 55.4, 1.4, 2.6, 12, 12);
tower(15, 46, -4, 2.6, 28, 6);
tower(-19, 54, -4, 2.5, 24, 6);

// WEST. Sail loft → battlement → exterior eave → watchroom → customs attic.
steps(-16, 41, 12, -1, 0, 8, 4.6);
deck(-46, -32, 29, 45, 20);
deck(-32, -24, 24, 38, 20);
deck(-46, -32, 24, 29, 20);
chamber(-39.1, -24.5, 24.5, 37.1, 20, 30, { south: [[-33, 6, 20, 6.5]], west: [[31, 5.6, 20, 6]], north: [[-30, 4, 23, 5]] }, "wood");
wall(-28.2, 30, 2.5, 5.5, 20, 1.2, "wood");
steps(-42, 29, 20, 0, -1, 6, 4.5);
deck(-52, -36, 6, 17, 26);
tower(-41.6, 3, -5, 4.8, 42, 9);
tower(-48, 29, -4, 3, 34, 8);
structuralWall(-45, 6, 4, 2.5, 26, 6);
deck(-52, -46, -3, 6, 26, "roof");
deck(-66.5, -52, -2.5, 2.5, 26, "wood");
deck(-66.5, -61.5, -5, -2.5, 26, "wood");
deck(-66.5, -52, -10, -5, 26, "wood");
structuralWall(-58, -3.75, 7, 2.5, -6, 39);
deck(-63, -43, -23, -10, 26);
chamber(-62.5, -46.5, -22, -10.5, 26, 35, {
  north: [[-56, 5.2, 26, 6], [-50, 5, 26, 6]],
  south: [[-55, 5.6, 26, 6]],
  east: [[-15, 5.2, 26, 6]],
});
tower(-61, -26, -4, 3.4, 42, 7);
steps(-43, -19, 26, 1, 0, 6, 4.5);
deck(-31, -23, -23, -16, 32);
// A turning hall where the stairs, the ship and the descending eaves meet.
// The east arch preserves the turn onto the ship at z = -5.
deck(-41.5, -23, -16, 3, 32, "roof");
chamber(-40.8, -23.5, -16, 1.5, 32, 41, {
  north: [[-29, 5.6, 32, 6.4]],
  south: [[-29, 6.2, 32, 6.6]],
  east: [[-5, 6, 32, 6.4]],
});
tower(-36, -24, -5, 2.7, 45, 9);
deck(-23, -17, -12, -3, 32, "wood");

// Stepped canopies. Each lower landing extends under the lip above it.
deck(-33, -21, 2.5, 8, 28, "roof");
deck(-27, -16, 7.5, 12.5, 24, "roof");
deck(-22, -12, 12, 17, 20, "roof");
deck(-17.5, -6, 16.5, 21, 16, "roof");

// DRY DOCK. The open side of the broken hull looks straight down to the jail.
deck(-17, 1.5, -12.4, -7.4, 32, "wood");
deck(-12.5, -9.5, -14.5, -12.4, 32, "iron");
wall(-11, -14.4, 3, 0.14, 32, 0.8, "wood");
deck(1.5, 6.5, -14, 15.5, 32, "wood");
steps(14.5, 13, 28, -1, 0, 4, 3.8);
deck(14.5, 19, -11.5, 15.5, 28, "wood");
deck(19, 25, -11.5, -6.5, 28, "wood");
export const mastX = [-17, -8, 0] as const;
export const mastZ = -7.66;
for (const x of mastX) wall(x, mastZ, 0.48, 0.48, 32, x === -8 ? 16 : 11, "wood");
wall(-15, -8.1, 2.6, 1.3, 32, 3.2, "wood");
wall(-8, -15.7, 0.78, 0.78, 6, 22, "wood");
wall(20, -18.2, 2, 1.2, 22, 2, "wood");
wall(6.3, -8, 0.4, 6, 32, 1.2, "wood");
for (const x of [1.65, 6.35]) wall(x, 3, 0.18, 15, 32, 0.83, "wood");
for (const x of [14.65, 18.85]) wall(x, 2, 0.18, 16, 28, 0.83, "wood");

// WATERLINE. The second half of the walk runs below its own approach.
deck(8, 10, 17, 24, 12);
steps(20, 21, 7, -1, 0, 5, 4.2);
deck(20, 32, 18, 23, 7);
steps(29, 31, 3, 0, -1, 4, 4.5);
deck(27, 32, 31, 35, 3);
steps(21, 33, 0, 1, 0, 3, 4);
deck(17, 21, 18, 35, 0, "canal");
deck(21, 31, 18, 24, 0, "canal");
deck(31, 44.5, 1, 24, 0, "canal");
chamber(
  32.1,
  44,
  1.2,
  23.8,
  0,
  8,
  {
    west: [
      [4, 5, 0, 6],
      [21, 5.2, 0, 6],
    ],
  },
  "canal",
);
steps(33, 4, 0, -1, 0, 6, 4.4);
deck(7, 19, -7, 1, 6, "canal");
deck(16, 21, 1, 7, 6, "canal");
deck(19, 25, -13, 1, 6, "canal");
deck(7, 19, -13, -7, 6, "canal");
deck(-11, 14, -17, -13, 6, "canal");
deck(-13, -11, -17, -13, 6, "canal");
deck(-11, 6, -13, -10, 6, "canal");
chamber(
  7.5,
  24.5,
  -12.6,
  -0.1,
  6,
  13,
  {
    north: [[10.7, 5, 6, 5.7]],
    south: [
      [13, 4.3],
      [19, 5.4],
    ],
    east: [[-6, 3, 8, 3]],
  },
  "canal",
);
steps(13, -2, 6, 0, 1, 6, 4);
deck(8, 16, 10, 14, 12);

// The two passages split beneath the same mast. The one behind the
// buttress goes to the lower dock, reachable on the first visit.
steps(-6, -17, 6, 0, -1, 6, 4.4);
deck(-9, -3, -33, -29, 12, "wood");
steps(-3, -31, 12, 1, 0, 7, 4.3);
deck(11, 20, -34, -25, 19, "wood");
steps(17, -25, 19, 0, 1, 3, 4.4);
deck(13, 22, -19, -13, 22, "wood");
steps(22, -16, 22, 1, 0, 3, 4);
deck(28, 33, -19, -15, 25);
// Let the window approach cross the top of the stairs. Stop both handrails
// short of the landing so the last post cannot snag a player turning in.
steps(30.5, -15, 25, 0, 1, 3, 4, 3);
deck(28, 28.5, -9.5, -9, 28);
deck(32.5, 33, -9.5, -9, 28);
deck(-25, -11, -21, -11, 6, "wood");
wall(-16, -18, 4.5, 4.5, 6, 9);
steps(-21, -21, 6, 0, -1, 6, 4.3);
deck(-25, -13, -45, -33, 12, "wood");

// CATHEDRAL. Stair within the east aisle; a U-shaped gallery leaves a
// double-height void over the door the player entered through.
deck(25, 50, -33, -19, 28);
deck(25, 28, -13.9, -9, 28);
deck(33, 50, -19, -9, 28);
deck(25, 50, -9, -2, 28);
chamber(25, 50, -33, -2, 28, 49, {
  west: [
    [-29, 4.6, 38, 8],
    [-9, 5.5, 28, 7],
  ],
  south: [[39, 5.6, 38, 7]],
});
deck(31, 48, -32, -29, 38);
deck(31, 42, -29, -20, 38);
deck(36, 42, -20, -2, 38);
steps(45, -9, 28, 0, -1, 10, 4.4);
for (const x of [34, 41.5]) {
  for (const z of [-25, -18, -11]) wall(x, z, 1.35, 1.35, 28, 10);
}
structuralWall(42.1, -18, 1, 13, 28, 9);
wall(33, -14, 4.5, 0.85, 28, 6);
deck(29, 31, -32, -26, 38);
steps(29, -29, 38, -1, 0, 7, 4.3);
deck(6, 15, -32, -26, 45);
deck(36, 43, -2, 2, 38, "roof");
deck(42.5, 48, -2.5, 2.5, 34, "wood");
deck(47.5, 53, -2.5, 2.5, 30, "roof");
deck(52.5, 59, -3, 6, 26, "wood");
deck(42, 59, 5.5, 15, 22);
deck(38, 42, -4, 10, 22, "wood");
deck(13, 38, -4, 2.5, 22);
deck(14, 20, -13, -4, 22, "wood");
// The cathedral floor above is the ceiling. A pitched roof would protrude into the nave.
deck(23, 38, -6, -4, 22);
deck(23, 38, 2.5, 7, 22);
chamber(23.5, 37.5, -5.5, 6.5, 22, 27.4, {
  west: [[-1, 5.6, 22, 4.8]], east: [[-1, 5.6, 22, 4.8]],
}, "tower", "flat");
deck(32, 42, 10, 14, 22, "roof");
steps(24, 12, 18, 1, 0, 4, 4);
deck(20, 24, 9, 18, 18, "roof");
steps(8, 15, 12, 1, 0, 6, 3.6);

// UPPER CIRCUIT. Both approaches to the beacon are permanent, including
// the maintenance stair hidden behind the bridge's north parapet.
deck(-3, 6, -32, -26, 45);
deck(0, 3, -43, -32, 45);
deck(-3, 0, -37.5, -32, 45);
deck(9, 15, -41, -32, 45);
wall(9.85, -33.4, 1.7, 0.65, 45, 1.35);
steps(15, -38, 45, 1, 0, 5, 4.1);
deck(25, 36, -46, -34, 50);
chamber(25.5, 35.5, -45.5, -34.5, 50, 59, {
  west: [[-38, 6, 50, 6.5]], east: [[-38, 6, 50, 6.5]],
}, "tower", "flat");
wall(31, -41.5, 2.1, 1.6, 50, 4, "iron");
steps(36, -38, 50, 1, 0, 5, 4);
deck(46, 52, -54, -34, 55);
steps(46, -50, 55, -1, 0, 5, 4.5);
deck(-11, 36, -54, -46, 60);
deck(12, 30, -46, -42, 60);
tower(22, -56, -5, 3.8, 79, 10);
steps(-27, -50, 52, 1, 0, 8, 4.3);
deck(-33, -27, -54, -46, 52, "garden");
deck(-33, -17, -46, -41.1, 52, "garden");
deck(-33, -17, -37.6, -32, 52, "garden");
deck(-33, -20.75, -41.1, -37.6, 52, "garden");
steps(0, -40, 45, -1, 0, 7, 4.3);
deck(-17.25, -14, -42.5, -37.6, 52, "garden");
deck(-17, -13, -37.6, -32, 52, "garden");

// Retaining walls, clock towers and the buttresses behind the glass.
export const supports = [
  [0, 54, -6, 23, 11.4, 4],
  [-11, 39, -6, 4, 11.4, 30],
  [-11, 16, -6, 2, 11.4, 16],
  [-35, 42, -6, 5, 19.4, 5],
  [-32, 26, -6, 16, 19.4, 4],
  [-48, 11, -6, 6, 25.4, 7],
  [-49, -15, -6, 20, 25.4, 5],
  [-32, -8, -6, 7, 31.4, 15],
  [-29, 5, -6, 6, 27.4, 4],
  [-22, 10, -6, 5, 23.4, 4],
  [-16, 14, -6, 4, 19.4, 4],
  [-20, -42, -6, 8, 11.4, 3],
  [-30, -43, -6, 5, 51.4, 16],
  [0, -53, -6, 21, 59.4, 2],
  [32, -52, -6, 7, 59.4, 3],
  [48, -45, -6, 4, 54.4, 12],
  [37, -31, -6, 25, 27.4, 3],
  [47, -17, -6, 5, 27.4, 21],
  [48, 10, -6, 9, 21.4, 8],
  [56, 2, -6, 3.2, 25.4, 3],
  [50, -1, -6, 1.8, 29.4, 1.7],
  [40, 6, 8, 3, 21.4, 4],
  [18, -6, 13, 2.5, 21.4, 3],
  [16, -16, -6, 3, 21.4, 3],
  [13, -30, -6, 3, 18.4, 3],
  [22, 15, 6, 2, 17.4, 2],
  [29, 32, -6, 3, 2.4, 3],
  [29.5, 18.6, -6, 1.7, 6.4, 1],
  [-20, -6, -6, 3, 31.4, 2],
  [-40, -21, -6, 2, 25.4, 3],
  [-64, -7, -6, 2, 25.4, 2],
  [3, 25, -6, 4, 11.4, 2],
  [4, 12, -6, 4, 11.4, 3],
  [0, -37, -6, 3, 44.4, 4],
  [12, -36, -6, 3, 44.4, 4],
] as const;
for (const [x, z, base, w, top, d] of supports) {
  const support = wall(x, z, w, d, base, top - base);
  // Long retaining walls, not the individual piers under the walkways.
  if (Math.max(w, d) >= 12) cameraWalls.push(support);
}
tower(-34, -37, -6, 3.1, 62, 9);
tower(53, -30, -6, 3, 58, 11);
tower(51, -7, -6, 2.4, 55, 9);
tower(24, -22, -6, 2.4, 53, 9);
tower(2, -45, -6, 2.5, 61, 8);
// Leave room behind the west stair for the low, south-facing camera.
tower(-27, 56, -6, 3.2, 24, 7);
tower(37, 28, -6, 3.3, 26, 5);
export const parapets = [
  [16, -53.8, 7, 0.46, 60],
  [21, -42.3, 17, 0.5, 60],
  [-32.7, -42, 0.45, 22, 52],
  [51.7, -44, 0.46, 18, 55],
  [-66.25, -4, 0.44, 11, 26],
  [-51.7, 11, 0.5, 9, 26],
  [-45.7, 36, 0.5, 14, 20],
  [58.7, 11, 0.5, 8, 22],
  [-8, 56.7, 8, 0.5, 12],
  [8, 56.7, 8, 0.5, 12],
  [5, -26.3, 15, 0.42, 45],
  [36.3, -12, 0.4, 15, 38],
] as const;
for (const [x, z, w, d, y] of parapets) wall(x, z, w, d, y, 0.84, "court");
export const planters = [
  [-26, -34, 52],
  [-18, -33.5, 52],
  [-23, -44, 52],
  [-31.45, -43, 52],
  [28, -44, 60],
  [14, -44, 60],
  [55, 13, 22],
  [-40, 41, 20],
  [7, 48, 12],
] as const;
for (const [x, z, y] of planters) {
  citadelSolids.push({ foot: { shape: "circle", x, z, r: 1.18 }, bottom: y, top: y + 3 });
}

// Reuse the furnished bays along the quays, cloisters and terraces.
gallery(-43, 45, 20, 2, -1, "wood");
gallery(-56, -23, 26, 3, 1, "tower");
gallery(-9, 7, 12, 3, 1, "court");
gallery(20, 18, 0, 2, 1, "canal", 9);
gallery(0, -17, 6, 1, 1, "canal", 11);
gallery(45, 15, 22, 3, -1, "wood");
gallery(-8, -54, 60, 4, 1, "tower", 6); // north boundary at z = -60
gallery(-29, -32, 52, 2, -1, "garden");
gallery(-22, -45, 12, 2, 1, "wood");
