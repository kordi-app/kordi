import { describe, expect, it } from "vitest";
import {
  clearings,
  entrance,
  fieldHeight,
  landmarks,
  meadowBounds,
  meadowTerrain,
  pond,
  shore,
  trails,
  windmill,
} from "./meadow";
import { terrainBlocked, terrainDepenetrate, terrainGround } from "./terrain";

describe("Windflower Meadow", () => {
  it("keeps both trail loops, the return gate and the route through both clearings walkable", () => {
    const paths = [
      ...trails,
      [
        [entrance.x, 35],
        [0, 4],
        [0, -10],
        [3, -18],
      ],
      [
        [-4, -23],
        [3, -18],
        [9, -24],
      ],
    ];
    for (const route of paths)
      for (let i = 1; i < route.length; i++) {
        const [x, z] = route[i - 1],
          [u, v] = route[i];
        const n = Math.ceil(Math.hypot(u - x, v - z) / 0.15);
        let previous = fieldHeight(x, z);
        for (let j = 0; j <= n; j++) {
          const a = x + ((u - x) * j) / n,
            b = z + ((v - z) * j) / n;
          const height = fieldHeight(a, b);
          expect(terrainBlocked(meadowTerrain, a, b, previous), `blocked at ${a},${b}`).toBe(false);
          expect(terrainGround(meadowTerrain, a, b, previous).height).toBeCloseTo(height);
          expect(Math.abs(height - previous)).toBeLessThan(0.18);
          previous = height;
        }
      }
  });
  it("recovers below the return trail without pushing the player past the edge of the map", () => {
    const z = 32.5, y = 6;
    expect(fieldHeight(0, z)).toBeGreaterThan(y + meadowTerrain.stepUp);
    expect(terrainDepenetrate(meadowTerrain, 0, z, y)).toEqual({ x: 0, z });
    expect(terrainGround(meadowTerrain, 0, z, y).height).toBeCloseTo(fieldHeight(0, z));
    // Recovery concerns only the continuous ground. Props and water still block.
    const lamp = landmarks.find((prop) => prop.kind === "Lamp")!;
    const out = terrainDepenetrate(meadowTerrain, lamp.x, lamp.z, fieldHeight(lamp.x, lamp.z));
    expect(Math.hypot(lamp.x - out.x, lamp.z - out.z)).toBeGreaterThan(lamp.radius);
  });

  it("has no tree colliders in the field, along the trails or at the gate", () => {
    const kinds = new Set(landmarks.map((prop) => prop.kind));
    expect(kinds).toEqual(new Set(["Mill", "Lamp", "Wall", "Moss", "Pebble"]));
    for (const [x, z] of [[-9.1, 31], [6.9, 31], [10.4, 20.5], [26.5, 17], [-11, -21], [-5, -28]]) {
      expect(terrainBlocked(meadowTerrain, x, z, fieldHeight(x, z))).toBe(false);
    }
  });
  it("keeps the playable area of each clearing free of blockers", () => {
    for (const { x, z, r } of clearings) {
      for (let a = -r; a <= r; a += 0.4)
        for (let b = -r; b <= r; b += 0.4) {
          if (Math.hypot(a, b) > r - 0.7) continue;
          expect(
            terrainBlocked(meadowTerrain, x + a, z + b, fieldHeight(x + a, z + b)),
            `clearing ${x + a},${z + b}`,
          ).toBe(false);
        }
    }
  });
  it("blocks the mill and all parts of the lake including its curved ends", () => {
    expect(terrainBlocked(meadowTerrain, windmill.x, windmill.z, 6)).toBe(true);
    for (let i = -40; i <= 40; i++)
      for (let j = -31; j <= 31; j++) {
        const x = pond.x + i * 0.25,
          z = pond.z + j * 0.25;
        if (shore(x, z) > 0) continue;
        expect(fieldHeight(x, z)).toBeLessThanOrEqual(pond.level + 0.0001);
        expect(terrainBlocked(meadowTerrain, x, z, 2)).toBe(true);
      }
  });
  it("has finite ground across the entire world", () => {
    for (let x = -meadowBounds.x; x <= meadowBounds.x; x += 1)
      for (let z = meadowBounds.zMin; z <= meadowBounds.zMax; z += 1) {
        const h = fieldHeight(x, z);
        expect(Number.isFinite(h) && h >= 0 && h < 20).toBe(true);
      }
  });
});
