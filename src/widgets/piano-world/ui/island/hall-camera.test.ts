import { Vector3 } from "three";
import { expect, it } from "vitest";
import { advanceFallsLift, enterFallsTrail, LIFT } from "../../engine/falls-lift";
import { BELFRY, BRIDGE_DEPTH, DRUMS, LAMPS, PIPES, STAIRS, TOWER, XYLO_BARS, XYLO_SHARPS } from "../../engine/island";
import { fieldHeight, landmarks } from "../../engine/meadow";
import { createCameraFloor, trackCameraFloor } from "../../engine/camera-floor";
import { createPlayerSim } from "../../engine/player";
import { groundAt } from "../../engine/physics";
import { TREES } from "../../engine/nature";
import { REGIONS } from "../../engine/regions";
import { terrainBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { bankHeight, bridgeTop, worktables } from "../../engine/yeoul";
import { createHallCamera, followHall } from "./hall-camera";
import { createForeground, updateForeground } from "../foreground";

const offset = new Vector3(...REGIONS.hall.camera);
const axis = new Vector3(0, 1, 0);

function frame(player: Vector3, yaw = 0, state = createHallCamera(), fps = 60) {
  const eye = new Vector3(), aim = new Vector3();
  const start = player.clone();
  const near = followHall(state, eye, aim, player, player.y, yaw, offset, 1 / fps);
  expect(player).toEqual(start);
  expect(eye.distanceTo(player)).toBeCloseTo(offset.length(), 6);
  expect(eye.clone().sub(player).distanceTo(offset.clone().applyAxisAngle(axis, state.yaw))).toBeLessThan(1e-6);
  expect(eye.distanceTo(aim)).toBeCloseTo(19, 6);
  return { eye, aim, near };
}

it("keeps every drum and both rows of the xylophone at the plaza camera height", () => {
  // Sample the naturals on the south half, clear of the overlapping sharps.
  const naturals = XYLO_BARS.map(bar => ({ ...bar, z: BRIDGE_DEPTH / 4 }));
  for (const pad of [...DRUMS, ...naturals, ...XYLO_SHARPS]) {
    const hit = groundAt(REGIONS.hall, pad.x, pad.z, pad.top);
    expect(hit.height).toBeCloseTo(pad.top);
    const solid = TERRAINS.island.solids[hit.solid!];
    const player = createPlayerSim(new Vector3(pad.x, pad.top, pad.z));
    expect(trackCameraFloor(createCameraFloor(), TERRAINS.island, 0, player, hit, true)).toBe(0);
    expect(solid.sound?.midi).toBe(pad.midi);
    if ("bounce" in pad) expect(solid.bounce).toBe(pad.bounce);
  }
});

it("settles continuously on a new Hall floor and resets on arrival", () => {
  for (const fps of [30, 60, 120]) {
    const state = createHallCamera();
    const eye = new Vector3(), aim = new Vector3();
    const step = (y: number) => {
      followHall(state, eye, aim, { x: 0, y, z: 0 }, y, 0, offset, 1 / fps);
      expect(eye.y - aim.y).toBeCloseTo(offset.y - 0.6, 6);
      return eye.y - offset.y;
    };
    let last = step(0);
    for (const target of [1, 0]) {
      for (let i = 0; i < fps / 2; i++) {
        const next = step(target);
        expect(Math.abs(next - last)).toBeLessThan(9 / fps);
        expect(Math.abs(target - next)).toBeLessThanOrEqual(Math.abs(target - last));
        last = next;
      }
      expect(last).toBeCloseTo(target, 3);
    }
    step(1);
    state.ready = false;
    expect(step(TOWER.top)).toBeCloseTo(TOWER.top, 6);
    expect(step(TOWER.top)).toBeCloseTo(TOWER.top, 6);
  }
});

it("holds a course jump level, eases onto a higher key and follows a long fall", () => {
  const state = createHallCamera();
  const eye = new Vector3(), aim = new Vector3();
  const step = (y: number, floor: number) => {
    followHall(state, eye, aim, { x: 0, y, z: 0 }, floor, 0, offset, 1 / 60, "course");
    return eye.y - offset.y;
  };
  expect(step(4, 4)).toBe(4);
  expect(step(5.25, 4)).toBe(4);
  const landing = step(4.8, 4.8);
  expect(landing).toBeGreaterThan(4);
  expect(landing).toBeLessThan(4.2);
  for (let i = 0; i < 40; i++) step(4.8, 4.8);
  expect(step(4.8, 4.8)).toBeCloseTo(4.8, 3);
  expect(step(1, 4.8)).toBeLessThan(1.7);
});

it("keeps the same offset behind every tree, pipe and lamp without changing body collisions", () => {
  for (const { x, z } of [...TREES, ...PIPES, ...LAMPS]) {
    expect(terrainBlocked(TERRAINS.island, x, z, 0)).toBe(true);
    for (const dx of [-0.32, 0, 0.32]) frame(new Vector3(x + dx, 0, z - 3.5));
  }
  for (const [x, z] of [[3.58, -59.6], [-7.25, -27.5], [7.38, -38.4], [3.4, -34]]) {
    frame(new Vector3(x, 0, z));
  }
});

it("keeps the same orbit through a fast turn and when crossing the gate piers and belfry", () => {
  for (const fps of [30, 60, 120]) {
    for (const [x, y, z] of [[0, 0, -42.38], [3.4, 0, -34], [-BELFRY.inset, TOWER.top, -44.3]]) {
      const state = createHallCamera();
      for (let i = 0; i <= 2 * fps; i++) {
        const player = new Vector3(x + 4.2 * (i / fps - 1), y, z);
        frame(player, i < fps ? 0 : Math.PI, state, fps);
      }
    }
  }
});

it("preserves the tower steps, landings, summit and shore views at every heading", () => {
  const places = [new Vector3(-62, 12.48, -55), new Vector3(-59, 13.99, -54.8), new Vector3(-76, 14.78, -50),
    new Vector3(16, 0, -79), new Vector3(-2.5, 0, 50), new Vector3(4, 0, 3.85), new Vector3(-73.5, 0, -22)];
  for (const { x, top, z } of STAIRS) places.push(new Vector3(x, top, z));
  for (const p of places) for (let i = 0; i < 16; i++) frame(p, (i * Math.PI) / 8);
});

it("only limits blocking architecture on the camera side and preserves the walking surface", () => {
  for (const player of [new Vector3(0, STAIRS[9].top, -50.8), new Vector3(-62, 0, -50)]) {
    const eye = new Vector3(), aim = new Vector3();
    const near = followHall(createHallCamera(), eye, aim, player, player.y, 0, offset, 1 / 60);
    const planes = createForeground();
    updateForeground(planes, eye, aim, player.y, near);
    const hidden = (p: Vector3) => planes.every(plane => plane.distanceToPoint(p) < 0);
    expect(hidden(eye)).toBe(true);
    expect(hidden(player)).toBe(false);
    expect(hidden(player.clone().add(new Vector3(0, 1, -3)))).toBe(false);
  }
});

it("does not cut away the cliff as the lift descends over the lower switch", () => {
  const player = new Vector3(LIFT.x, LIFT.low - LIFT.press, LIFT.z);
  const start = 1000;
  enterFallsTrail(true, { startedAt: start, toTop: false }, start);
  try {
    for (let ms = 0; ms <= LIFT.durationMs; ms += 25) {
      advanceFallsLift(null, start + ms);
      expect(frame(player).near).toBe(0.1);
    }
  } finally {
    enterFallsTrail(false);
  }
});

it("never slices the village when rails, shop walls or trees cross the view", () => {
  for (const [x, z] of [[1.93, 4.84], [-1.93, 4.84], [-5.4, -2], [9, -1.05], [-8, 2.4], [4, -19]]) {
    const p = new Vector3(x, bankHeight(x, z), z);
    const state = createHallCamera();
    const eye = new Vector3(), aim = new Vector3();
    for (let i = 0; i < 48; i++) {
      const near = followHall(state, eye, aim, p, p.y, i * Math.PI / 24, offset, 1 / 60, "yeoul");
      expect(near).toBe(0.1);
      expect(eye.distanceTo(p)).toBeCloseTo(offset.length(), 6);
    }
  }
});

it("anchors village worktables on the bank beneath each one", () => {
  for (const { x, z, top } of Object.values(worktables)) {
    const bank = bankHeight(x, z);
    const player = createPlayerSim(new Vector3(x, bank + top, z));
    const hit = groundAt(REGIONS.yeoul, x, z, player.pos.y);
    expect(hit.height).toBeCloseTo(bank + top);
    expect(trackCameraFloor(createCameraFloor(), TERRAINS.yeoul, 0, player, hit, false)).toBeCloseTo(bank);
  }
});

it("tracks the bridge deck through a jump and keeps the meadow grade over rocks", () => {
  for (const z of [6, 9, 12]) {
    const p = new Vector3(0, bridgeTop(z) + 1, z);
    const hit = groundAt(REGIONS.yeoul, p.x, p.z, p.y);
    const player = createPlayerSim(p);
    player.airborne = player.jumped = true;
    expect(trackCameraFloor(createCameraFloor(), TERRAINS.yeoul, 0, player, hit, false)).toBeCloseTo(bridgeTop(z));
  }
  const rock = landmarks.find(item => item.kind === "Pebble")!;
  const h = fieldHeight(rock.x, rock.z);
  const p = new Vector3(rock.x, h + 1, rock.z);
  const hit = groundAt(REGIONS.meadow, p.x, p.z, p.y);
  expect(hit.height).toBeGreaterThan(h);
  expect(trackCameraFloor(createCameraFloor(), TERRAINS.meadow, 0, createPlayerSim(p), hit, false)).toBeCloseTo(h);
});
