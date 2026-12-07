import { describe, expect, it } from "vitest";
import { decorColliders } from "./decor";
import { BOUNDS, KEYS, keyAt } from "./layout";
import { NEON_STOPS } from "./neon-stops";
import { PORTAL_RADIUS, REGIONS } from "./regions";
import {
  CATHEDRAL_BELLS, ECHO_ALCOVE, JAZZ_SPOTS, LOUNGE_RECORDS, LOUNGE_REPLY, MURAL_PADS,
  enterNeonPlay, neonCell, neonLoop, resetChapelPlay, resetLoungePlay, tapMural,
  updateChapelPlay, updateLoungePlay, updateNeonLoop,
} from "./venue-play";

describe("walk-up music rooms", () => {
  it("toggles the loop on contact edges without a timer or needing to stand still", () => {
    enterNeonPlay();
    const pad = neonCell(0, 1);
    expect(updateNeonLoop(pad, false)).toBeNull();
    expect(updateNeonLoop(pad, true)).toEqual({ track: 0, beat: 1, on: true });
    expect(updateNeonLoop(pad, true)).toBeNull();
    expect(updateNeonLoop(neonCell(1, 4), true)).toEqual({ track: 1, beat: 4, on: true });
    expect(updateNeonLoop(pad, true)).toEqual({ track: 0, beat: 1, on: false });
    expect(neonLoop.active).toBe(true);
    updateNeonLoop({ x: 0, z: -19 }, true);
    expect(neonLoop.active).toBe(false);
    expect(neonLoop.step).toBe(-1);
  });

  it("lets distinct mural tiles answer in any order and preserves the local composition", () => {
    enterNeonPlay();
    expect(tapMural(MURAL_PADS[4], true, 1)).toBe(4);
    expect(tapMural(MURAL_PADS[4], true, 1.5)).toBe(-1);
    expect(tapMural(MURAL_PADS[0], true, 2)).toBe(0);
    expect(tapMural(MURAL_PADS[4], true, 3)).toBe(4);
  });

  it("answers any recent melody and keeps the newest six notes without filling with held notes", () => {
    resetChapelPlay();
    const onFloor = { x: 0, z: 0 };
    updateChapelPlay(onFloor, true, 54, 1);
    updateChapelPlay(onFloor, true, 54, 1.1);
    [55, 57, 58, 60, 63, 69].forEach((note, i) => updateChapelPlay(onFloor, true, note, 2 + i));
    expect(updateChapelPlay(ECHO_ALCOVE, true, null, 11).notes).toEqual([55, 57, 58, 60, 63, 69]);
    expect(updateChapelPlay(ECHO_ALCOVE, true, null, 12).echo).toBe(false);
    expect(updateChapelPlay(CATHEDRAL_BELLS[1], true, null, 13).bell).toBe(1);
  });

  it("switches jazz perspectives immediately and answers once per approach", () => {
    resetLoungePlay();
    expect(updateLoungePlay(JAZZ_SPOTS[0], true, 1).mix).toBe("bass");
    expect(updateLoungePlay(JAZZ_SPOTS[2], true, 2).mix).toBe("keys");
    expect(updateLoungePlay(LOUNGE_REPLY, true, 3).reply).toBe(true);
    expect(updateLoungePlay(LOUNGE_REPLY, true, 4).reply).toBe(false);
    expect(updateLoungePlay(LOUNGE_RECORDS[1], true, 5).record?.style).toBe("bossa");
    expect(updateLoungePlay(LOUNGE_RECORDS[1], true, 6).record).toBeNull();
    expect(updateLoungePlay(LOUNGE_RECORDS[2], true, 7).record?.style).toBe("ballad");
  });

  it("leaves a walkable margin from modeled fixtures to every interaction center", () => {
    for (const [region, spots] of [
      ["cathedral", [...CATHEDRAL_BELLS, ECHO_ALCOVE]],
      ["lounge", [...JAZZ_SPOTS, ...LOUNGE_RECORDS, LOUNGE_REPLY]],
    ] as const) {
      const solids = decorColliders(region);
      for (const spot of spots) {
        expect(spot.z).toBeGreaterThan(BOUNDS.zMin);
        expect(spot.z).toBeLessThan(BOUNDS.zMax);
        expect(REGIONS[region].portals.every((portal) => Math.hypot(portal.x - spot.x, portal.z - spot.z) > PORTAL_RADIUS + spot.r)).toBe(true);
        expect(solids.every(({ x, z, radius }) => Math.hypot(x - spot.x, z - spot.z) > radius + 0.46)).toBe(true);
      }
    }
    for (const pad of MURAL_PADS) {
      expect(Math.hypot(pad.x - NEON_STOPS.neonArcade.x, pad.z - NEON_STOPS.neonArcade.z)).toBeGreaterThan(1.05);
    }
  });
});

it("uses an exact nearest-center black-key lookup over the whole keyboard and cropped bands", () => {
  for (const range of [undefined, [48, 84]] as const) {
    for (const z of [-2.51, -2.5, -1.9, 0, 0.595, 0.6, 2.5, 2.51]) {
      for (let ix = -521; ix <= 521; ix++) {
        const x = ix / 20;
        // Preserve the old precedence: test all black keys before the full one-unit wide white key slots.
        const black = KEYS.find((key) => key.black && Math.abs(x - key.x) <= key.width / 2 && Math.abs(z - key.z) <= key.length / 2);
        const hit = black ?? (Math.abs(z) <= 2.5 ? KEYS.filter((key) => !key.black)[Math.round(x + 25.5)] : undefined);
        const expected = hit && (!range || (hit.midi >= range[0] && hit.midi <= range[1])) ? hit.midi : undefined;
        expect(keyAt(x, z, range)?.midi).toBe(expected);
      }
    }
  }
});
