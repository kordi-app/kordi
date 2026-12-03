import { describe, expect, it } from "vitest";
import { DirectionInput } from "./direction-input";
import { createPlayerSim, stepGait, walk } from "./player";
import { RUN_SPEED, SPEED, type Direction } from "./physics";
import { WORLD_CONTRACT } from "./world-contract";

describe("double-tap running", () => {
  it.each<[string, Direction]>([["ArrowUp", "up"], ["KeyA", "left"], ["pad-down", "down"], ["ArrowRight", "right"]])(
    "%s starts walking, then runs for the second hold",
    (key, direction) => {
      const controls = new DirectionInput();
      controls.press(key, direction, 0);
      controls.press(key, direction, 65);
      expect(controls.input[direction]).toBe(true);
      expect(controls.input.runDirection).toBeNull();
      controls.release(key);
      controls.press(key, direction, 160);
      expect(controls.input.runDirection).toBe(direction);
      controls.release(key);
      expect(controls.input[direction]).toBe(false);
      expect(controls.input.runDirection).toBeNull();
    },
  );

  it("starts a fresh double tap after a different key, a long pause, or an interrupted input", () => {
    const controls = new DirectionInput();
    controls.press("KeyW", "up", 100);
    controls.release("KeyW");
    controls.press("ArrowUp", "up", 150);
    expect(controls.input.runDirection).toBeNull();
    controls.release("ArrowUp");
    controls.press("ArrowUp", "up", 650);
    expect(controls.input.runDirection).toBeNull();
    controls.reset();
    controls.press("ArrowUp", "up", 710);
    expect(controls.input.runDirection).toBeNull();
    controls.press("pad-left", "left", 750);
    controls.release("pad-left", true);
    controls.press("pad-left", "left", 820);
    expect(controls.input.runDirection).toBeNull();
  });

  it("keeps an equivalent held key walking when the sprint key is released", () => {
    const controls = new DirectionInput();
    controls.press("KeyD", "right", 0);
    controls.release("KeyD");
    controls.press("KeyD", "right", 120);
    controls.press("ArrowRight", "right", 200);
    controls.release("KeyD");
    expect(controls.input.right).toBe(true);
    expect(controls.input.runDirection).toBeNull();
  });

  it("uses the same top speed on a diagonal and stays within the server movement budget", () => {
    const controls = new DirectionInput();
    const player = createPlayerSim({ x: 0, y: 0, z: 0, set() {} });
    const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
    const env = { bounds: { x: 50, zMin: -50, zMax: 50 }, course: null, island: null, props: [], players: [] };
    const advance = () => {
      for (let tick = 0; tick < 60; tick++) {
        const { speed } = walk(player, controls.input, 1 / 60, env, motion);
        stepGait(motion, 1 / 60, speed);
      }
      return Math.hypot(player.vx, player.vz);
    };
    controls.press("KeyW", "up", 0);
    expect(advance()).toBeCloseTo(SPEED);
    controls.release("KeyW");
    controls.press("KeyW", "up", 1000);
    controls.release("KeyW");
    controls.press("KeyW", "up", 1120);
    controls.press("KeyD", "right", 1140);
    expect(advance()).toBeCloseTo(RUN_SPEED);
    expect(motion.amount).toBeGreaterThan(1);
    expect(RUN_SPEED).toBeLessThan(WORLD_CONTRACT.movement.maxHorizontalSpeed);
    controls.release("KeyW");
    expect(advance()).toBeCloseTo(SPEED);
    controls.release("KeyD");
    expect(advance()).toBe(0);
  });
});
