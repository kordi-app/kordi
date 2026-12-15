import { describe, expect, it } from "vitest";
import { HALL_FRONT_PIER } from "./hall-pier";
import { createFootsteps, footMaterial, REMOTE_FOOT_VOICES, stepFootsteps, type Footstep } from "./footsteps";
import { groundAt } from "./physics";
import { REGIONS } from "./regions";
import { POOL } from "./water";

const hall = REGIONS.hall;
const ground = (x: number, z: number) => groundAt(hall, x, z, 0);
const local = { x: -17, z: 8, y: 0 };

describe("material footsteps", () => {
  it("distinguishes actual wood over water, beach sand, meadow, pool, plaza and steel teeth", () => {
    for (const [x, z, expected] of [
      [HALL_FRONT_PIER.x, HALL_FRONT_PIER.z + 1, "wood"], [-15, 47, "sand"],
      [-21, 25, "grass"], [POOL.x, POOL.z, "water"], [-10, 10, "stone"],
    ] as const) expect(footMaterial(hall, x, z, ground(x, z))).toBe(expected);
    expect(footMaterial(REGIONS.musicbox, 0.8, -5, groundAt(REGIONS.musicbox, 0.8, -5, 0.5))).toBe("metal");
    expect(footMaterial(REGIONS.musicbox, 0.8, 5, groundAt(REGIONS.musicbox, 0.8, 5, 0))).toBe("cloth");
  });

  it("uses recorded samples only for local walking on the plaza stone", () => {
    for (const [x, z, recorded] of [[-17, 8, true], [-21, 25, false]] as const) {
      const state = createFootsteps(), hits: Footstep[] = [];
      for (let i = 0; i <= 20; i++) {
        const point = { x: x + i * 0.1, z, y: 0 };
        stepFootsteps(state, i / 60, hall, point, true, ground(point.x, z), new Map(), hit => hits.push(hit));
      }
      expect(hits).toHaveLength(1);
      expect(Boolean(hits[0].plaza)).toBe(recorded);
    }
  });

  it("synchronizes quiet feet to motion, quickens on a run, and only sounds once on landing", () => {
    function seconds(speed: number) {
      const state = createFootsteps(), remotes = new Map(), heard: Footstep[] = [];
      for (let i = 0; i <= 180; i++) {
        const p = { ...local, x: local.x + speed * i / 60 };
        stepFootsteps(state, i / 60, hall, p, true, ground(p.x, p.z), remotes, h => heard.push(h));
      }
      return heard.length;
    }
    expect(seconds(0)).toBe(0);
    expect(seconds(5.8)).toBeGreaterThan(seconds(4.2));
    const state = createFootsteps(), remotes = new Map(), heard: Footstep[] = [];
    for (let i = 0; i <= 60; i++) {
      const y = Math.sin(Math.PI * i / 60);
      stepFootsteps(state, i / 60, hall, { ...local, y }, i === 0 || i === 60, ground(local.x, local.z), remotes, h => heard.push(h));
    }
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ local: true, pan: 0, landing: true });
    stepFootsteps(state, 1.1, hall, { x: 90, z: 31 }, true, ground(90, 31), remotes, h => heard.push(h));
    expect(heard).toHaveLength(1);
  });

  it("prioritizes nearby contacts regardless of packet order and reserves the local foot in a 50-player room", () => {
    const state = createFootsteps(), remotes = new Map<string, { x: number; y: number; z: number }>();
    const heard: { time: number; hit: Footstep }[] = [];
    for (let i = 49; i >= 0; i--) {
      remotes.set(String(i), { x: local.x + (i % 2 ? -1 : 1) * (i + .5),
        z: local.z, y: 0 });
    }
    for (let i = 0; i <= 20; i++) {
      const z = local.z + i * .5;
      for (const p of remotes.values()) p.z = z;
      stepFootsteps(state, i * .1, hall, { ...local, z }, true, ground(local.x, z), remotes,
        hit => heard.push({ time: i / 10, hit }));
    }
    expect(state.remotes.size).toBe(14);
    const peers = heard.filter(row => !row.hit.local);
    expect(peers.length).toBeGreaterThan(12);
    expect(peers.some(row => row.hit.pan > 0)).toBe(true);
    expect(peers.some(row => row.hit.pan < 0)).toBe(true);
    for (const row of peers) {
      expect(peers.filter(p => p.time > row.time - 0.259 && p.time <= row.time).length).toBeLessThanOrEqual(REMOTE_FOOT_VOICES);
      expect(row.hit.volume).toBeGreaterThan(.15); // the nearest three win, including the last player in the packet
    }
    expect(heard.filter(row => row.hit.local)).toHaveLength(6);
    remotes.clear();
    stepFootsteps(state, 2.1, hall, local, true, ground(local.x, local.z), remotes, () => {});
    expect(state.remotes.size).toBe(0);
  });
});

it("carries footsteps through the breach without connecting unrelated floors", () => {
  function listen(x: number) {
    const player = {x, y: 6, z: -14};
    const heard: Footstep[] = [];
    const state = createFootsteps();
    const region = REGIONS.citadel;
    for (let i=0;i<10;i++) {
      const peer = {x: x + .2*i, y:32, z:-10};
      stepFootsteps(state,i*.05,region,player,true,groundAt(region,x,-14,6),
        new Map([["other",peer]]),hit=>heard.push(hit));
    }
    return heard;
  }
  expect(listen(-11)).toMatchObject([{local:false,material:"wood"}]);
  expect(listen(-16)).toEqual([]);
});
