import type { Solid } from "./terrain";

interface Deck {
  x: number;
  z: number;
  w: number;
  d: number;
  top: number;
}

export const RELAY_STAIRS: readonly Deck[] = [0, 1, 2].map(i => ({
  x: -7.1, z: -10.55 - i, w: 2.45, d: 1, top: 0.24 * (i + 1),
}));

type Station = 1 | 2 | 3;
interface Relay {
  station: Station;
  roof: Deck;
  pad: { x: number; z: number };
  mast: { x: number; z: number; h: number };
  color: string;
}

export const RELAYS: readonly Relay[] = [
  { station: 1, roof: { x: -7.1, z: -14.35, w: 2.85, d: 2.6, top: 0.96 },
    pad: { x: -7.1, z: -14.35 }, mast: { x: -6.03, z: -15.26, h: 1.37 }, color: "#53fff0" },
  { station: 2, roof: { x: -10.6, z: -14.35, w: 2.75, d: 2.65, top: 1.65 },
    pad: { x: -10.6, z: -14.35 }, mast: { x: -11.59, z: -15.26, h: 1.62 }, color: "#ff75b3" },
  { station: 3, roof: { x: -12.1, z: -17.72, w: 5.1, d: 2.43, top: 2.35 },
    pad: { x: -12.2, z: -17.75 }, mast: { x: -13.92, z: -18.35, h: 2.48 }, color: "#ffcc65" },
];
export const RELAY_PAD = { r: 0.67, h: 0.08 };

const deckSolid = (deck: Deck): Solid => ({
  foot: { shape: "box", x: deck.x, z: deck.z, w: deck.w, d: deck.d }, bottom: 0, top: deck.top, platform: true,
});
const relayTags = new Map(RELAYS.map(({ station }) => [`neon:relay:${station}`, station]));
export const relayStation = (solid?: Solid) => solid?.tag ? relayTags.get(solid.tag) ?? null : null;

export const NEON_RELAY_SOLIDS: readonly Solid[] = [
  ...RELAY_STAIRS.map(deckSolid),
  ...RELAYS.flatMap(({ station, roof, pad, mast }): Solid[] => [
    deckSolid(roof),
    { foot: { shape: "circle", ...pad, r: RELAY_PAD.r }, bottom: roof.top, top: roof.top + RELAY_PAD.h,
      tag: `neon:relay:${station}` },
    { foot: { shape: "circle", x: mast.x, z: mast.z, r: 0.18 }, bottom: roof.top, top: roof.top + mast.h },
  ]),
];

export type NeonRelayEvent = { kind: "tuned"; station: 1 | 2 } | { kind: "broadcast" };

export const neonRelayRun = { tuned: 0, contact: null as Station | null, broadcastAt: -Infinity };

export function enterNeonRelay() {
  neonRelayRun.tuned = 0;
  neonRelayRun.contact = null;
  neonRelayRun.broadcastAt = -Infinity;
}

/** Contact edges keep standing on a pad quiet. Misses preserve the last successful tune. */
export function stepNeonRelay(station: Station | null, now: number): NeonRelayEvent | null {
  if (neonRelayRun.contact === station) return null;
  neonRelayRun.contact = station;
  if (neonRelayRun.tuned === 3 && station === 1) {
    neonRelayRun.tuned = 0;
    neonRelayRun.broadcastAt = -Infinity;
  }
  if (station === null || station !== neonRelayRun.tuned + 1) return null;
  neonRelayRun.tuned = station;
  if (station !== 3) return { kind: "tuned", station };
  neonRelayRun.broadcastAt = now;
  return { kind: "broadcast" };
}
