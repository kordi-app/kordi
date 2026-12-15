import { describe, expect, it } from "vitest";
import { DirectionInput } from "./direction-input";
import { createPlayerSim, walk } from "./player";
import { GROUND_ACCEL, RUN_SPEED, SPEED } from "./physics";

function walker() {
  const controls = new DirectionInput();
  const input = controls.input;
  const player = createPlayerSim({ x: 0, y: 0, z: 0, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const env = { bounds: { x: 50, zMin: -50, zMax: 50 }, course: null, island: null, props: [], players: [] };
  const tick = () => walk(player, input, 1 / 60, env, motion);
  const settle = () => {
    for (let i = 0; i < 30; i++) tick();
    return Math.hypot(player.vx, player.vz);
  };
  return { controls, input, player, tick, settle };
}

describe("analog walking", () => {
  it.each([[0.12, SPEED / 6], [0.36, SPEED / 2], [0.72, SPEED], [0.86, (SPEED + RUN_SPEED) / 2], [1, RUN_SPEED]])(
    "at radius %f moves at %f in an arbitrary direction",
    (radius, speed) => {
      const { input, player, settle } = walker();
      input.stickX = Math.sin(0.37) * radius;
      input.stickZ = -Math.cos(0.37) * radius;
      expect(settle()).toBeCloseTo(speed);
      expect(player.vx).toBeCloseTo(Math.sin(0.37) * speed);
      expect(player.vz).toBeCloseTo(-Math.cos(0.37) * speed);
    },
  );

  it("keeps the first step on the requested heading with the same acceleration as a cardinal direction", () => {
    const { input, player, tick } = walker();
    input.stickX = 0.8;
    input.stickZ = 0.6;
    const first = tick();
    expect(first.steering).toBe(true);
    expect(first.speed).toBeCloseTo(GROUND_ACCEL / 60);
    expect(player.vx / player.vz).toBeCloseTo(4 / 3);
    input.stickX = 0;
    input.stickZ = 0;
    expect(tick().steering).toBe(false);
  });

  it("reports movement through coasting and stops when blocked, even while steering", () => {
    const { input, player, tick, settle } = walker();
    expect(tick().moving).toBe(false);
    input.right = true;
    settle();
    input.right = false;
    expect(tick()).toMatchObject({ steering: false, moving: true });
    settle();
    expect(tick().moving).toBe(false);
    player.pos.x = 50;
    input.stickX = 1;
    expect(tick()).toMatchObject({ steering: true, moving: false });
    input.stickZ = .5;
    expect(tick().moving).toBe(true);
  });

  it("preserves held keyboard movement and resumes the stick when the key is released", () => {
    const { controls, input, player, settle } = walker();
    input.stickZ = 0.36;
    controls.press("KeyD", "right", 0);
    expect(settle()).toBeCloseTo(SPEED);
    controls.release("KeyD");
    controls.press("KeyD", "right", 140);
    expect(settle()).toBeCloseTo(RUN_SPEED);
    expect(player.vz).toBe(0);
    controls.release("KeyD");
    expect(settle()).toBeCloseTo(SPEED / 2);
    expect(player.vx).toBe(0);
    controls.reset();
    expect(settle()).toBe(0);
  });
});
