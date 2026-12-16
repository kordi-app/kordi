import { test, expect, type Page } from "@playwright/test";
import { collectErrors, openWorld, teleport, waitForRegion, where } from "./world";

async function walk(page: Page, axis: "x" | "z", target: number) {
  const start = (await where(page))[axis];
  const sign = Math.sign(target - start);
  if (!sign) return;
  const key = axis === "x" ? (sign > 0 ? "ArrowRight" : "ArrowLeft") : sign > 0 ? "ArrowDown" : "ArrowUp";
  await page.keyboard.down(key);
  try {
    // SwiftShader can take a minute to cross the ship. Keep the key held
    // and require progress on each stretch, even on a slow renderer.
    const stretches = Math.ceil(Math.abs(target - start) / 8);
    for (let i = 1; i <= stretches; i++) {
      const next = start + (target - start) * (i / stretches);
      await page.waitForFunction(
        ({ axis, sign, next }) => sign * (next - window.__kordi!.pos[axis]) < 0.32,
        { axis, sign, next },
        { timeout: 22_000 },
      );
    }
  } catch (error) {
    throw new Error(JSON.stringify({ axis, target, position: await where(page) }), { cause: error });
  } finally {
    await page.keyboard.up(key);
  }
}

test("walk through the bell tower, find the sail loft and return through the entrance", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: 0, z: -37, y: 0 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(-37);
  await page.keyboard.down("ArrowUp");
  await waitForRegion(page, "citadel");
  await page.keyboard.up("ArrowUp");
  await follow(page, [
    [-8, 51, 12],
    [-8, 36, 12],
    [-14, 36, 12],
    [-14, 41, 12],
    [-33, 41, 20],
    [-33, 31, 20],
    [-42, 31, 20],
    [-42, 10, 26],
  ]);
  await teleport(page, { x: 0, y: 12, z: 51 });
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(12);
  await page.keyboard.down("ArrowDown");
  await waitForRegion(page, "hall");
  await page.keyboard.up("ArrowDown");
  expect((await where(page)).z).toBeGreaterThan(-41);
  expect(errors).toEqual([]);
});

// Walk from the previous corner with keyboard input. Teleports are only
// used to choose a starting point for an independent stretch of the map.
async function follow(page: Page, route: [number, number, number][]) {
  for (const [x, z, y] of route) {
    const pos = await where(page);
    if (Math.abs(pos.x - x) > 0.65) await walk(page, "x", x);
    if (Math.abs(pos.z - z) > 0.65) await walk(page, "z", z);
    await expect.poll(async () => (await where(page)).y, { timeout: 8000 }).toBeCloseTo(y, 1);
  }
}

async function startAt(page: Page, x: number, y: number, z: number) {
  await openWorld(page, "citadel");
  await teleport(page, { x, y, z });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(x);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(y);
}

test("circle the waterwheel and come back through the jail window", async ({ page }) => {
  await startAt(page, 3, 12, 15);
  await follow(page, [
    [3, 21, 12],
    [29, 21, 7],
    [29, 33, 3],
    [19, 33, 0],
    [19, 21, 0],
    [34, 21, 0],
    [34, 4, 0],
    [18, 4, 6],
    [18, -3, 6],
    [13, -3, 6],
    [13, 12, 12],
    [3, 12, 12],
  ]);
});

test("enter the northern gallery from the watchroom and walk through all three bays", async ({ page }) => {
  const errors = collectErrors(page);
  await startAt(page, -56, 26, -15);
  await follow(page, [
    [-56, -29, 26],
    [-44, -29, 26],
    [-50, -29, 26],
    [-50, -15, 26],
  ]);
  expect(errors).toEqual([]);
});

test("cross the broken ship and enter through the cathedral window", async ({ page }) => {
  await startAt(page, -29, 32, -5);
  await follow(page, [
    [-20, -5, 32],
    [-20, -10, 32],
    [4, -10, 32],
    [4, 13, 32],
    [17, 13, 28],
    [17, -9, 28],
    [26, -9, 28],
  ]);
});

test("climb inside the nave then descend the four awnings to the barracks", async ({ page }) => {
  await startAt(page, 26, 28, -9);
  await follow(page, [
    [26, -7, 28],
    [45, -7, 28],
    [45, -30.5, 38],
    [39, -30.5, 38],
    [39, 0, 38],
    [46, 0, 34],
    [51, 0, 30],
    [55, 0, 26],
    [55, 9, 22],
    [40, 9, 22],
    [40, -1, 22],
    [17, -1, 22],
    [17, -16, 22],
  ]);
});

test("reach the beacon through the lighthouse works and descend to the garden", async ({ page }) => {
  await startAt(page, 12, 45, -29);
  await follow(page, [
    [12, -38, 45],
    [48, -38, 55],
    [48, -50, 55],
    [21, -50, 60],
    [-29, -50, 52],
    [-29, -39, 52],
  ]);
});

test("the front gate is open on arrival without collecting or operating anything", async ({ page }) => {
  await openWorld(page, "citadel");
  await follow(page, [
    [-8, 51, 12],
    [-8, 28, 12],
    [3, 28, 12],
    [3, 15, 12],
  ]);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(12);
  await expect(page.getByText(/◆|호박석|발판을 밟아|안쪽에서 열려요/)).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("world.citadel-")))).toEqual([]);
});

test("old saves cannot lock the lower passage or reactivate collectibles", async ({ page }) => {
  const previous = {
    "kordi:v1:world.citadel-ways": '["plank"]',
    "kordi:v1:world.citadel-seals": "[1,2,7]",
    "kordi:v1:world.citadel-trip": '{"startedAt":9899999999999,"toTop":true}',
  };
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, previous);
  await openWorld(page, "citadel");
  await teleport(page, { x: -6, y: 6, z: -14 });
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(6);
  await follow(page, [
    [-21, -14, 6],
    [-21, -37, 12],
  ]);
  const startedAt = await page.evaluate(() => window.__kordi!.lift?.startedAt);
  expect(startedAt).toBeGreaterThan(0);
  expect(startedAt).toBeLessThan(Date.now() + 1000);
  await expect(page.getByText(/◆|호박석|발판을 밟아/)).toHaveCount(0);
  const saved = await page.evaluate(
    (keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])),
    Object.keys(previous),
  );
  expect(saved).toEqual(previous);
});

test("go around the outside of the watchroom and walk the eaves down to the well", async ({ page }) => {
  await startAt(page, -42, 26, 10);
  await follow(page, [
    [-49, 10, 26],
    [-49, 0, 26],
    [-64, 0, 26],
    [-64, -7.5, 26],
    [-55, -7.5, 26],
    [-55, -15, 26],
    [-45, -15, 26],
    [-45, -19, 26],
    [-29, -19, 32],
    [-29, -5, 32],
    [-29, 6, 28],
    [-24, 6, 28],
    [-24, 10, 24],
    [-19, 10, 24],
    [-19, 14, 20],
    [-15, 14, 20],
    [-15, 19, 16],
    [-9, 19, 16],
    [-9, 23, 12],
    [-9, 15, 12],
    [3, 15, 12],
  ]);
});

test("crossing behind a cathedral pillar never changes framing, even for one frame", async ({ page }) => {
  await startAt(page, 37, 28, -22);
  const initial = await page.evaluate(() => window.__kordi!.keepView!);
  await page.keyboard.down("ArrowLeft");
  try {
    const result = await page.evaluate((before) => new Promise<{ crossed: boolean; drift: number }>((resolve) => {
      let crossed = false;
      let drift = 0;
      function sample() {
        const { pos, keepView, walkView } = window.__kordi!;
        // The pillar is at (34, -18), between the camera and this lane.
        if (Math.abs(pos.x - 34) < 0.65) crossed = true;
        drift = Math.max(drift,
          Math.abs(pos.z + 22),
          Math.abs(keepView!.yaw - before.yaw),
          Math.abs(keepView!.distance - before.distance),
          Math.abs(keepView!.playerDistance - before.playerDistance),
          Math.abs(keepView!.zoom - before.zoom),
          Math.abs(keepView!.scale - before.scale),
          Math.abs(walkView!.range - 8),
        );
        if (pos.x > 31.5) requestAnimationFrame(sample);
        else resolve({ crossed, drift });
      }
      sample();
    }), initial);
    expect(result.crossed).toBe(true);
    expect(result.drift).toBeLessThan(0.0001);
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
});

async function expectStationaryView(page: Page) {
  const drift = await page.evaluate(async () => {
    const { distance, zoom, playerDistance } = window.__kordi!.keepView!;
    let maxDrift = 0;
    // Sample every rendered frame, including the old delayed turn and its entire arc.
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame);
      const view = window.__kordi!.keepView!;
      maxDrift = Math.max(maxDrift, Math.abs(view.yaw), Math.abs(view.distance - distance),
        Math.abs(view.playerDistance - playerDistance), Math.abs(view.zoom - zoom));
    }
    return maxDrift;
  });
  expect(drift).toBeLessThan(0.0001);
}

test("standing behind the pillar keeps the view until a manual turn", async ({ page }) => {
  await startAt(page, 34, 28, -22);
  await expectStationaryView(page);
  const canvas = (await page.locator("canvas").first().boundingBox())!;
  const x = canvas.x + canvas.width / 2, y = canvas.y + canvas.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__kordi!.keepView!.yaw)).toBeCloseTo(0.54, 2);
  const view = await page.evaluate(() => window.__kordi!.keepView!);
  expect(view.distance).toBeCloseTo(Math.hypot(8, 2.4), 5);
});

test("the camera stays inside the sail loft without turning away from its back wall", async ({ page }) => {
  await startAt(page, -45.22, 20, 54.42);
  await expect(page.getByText("돛 수선소", { exact: true })).toBeVisible();
  await expectStationaryView(page);
  const view = await page.evaluate(() => window.__kordi!.walkView!);
  expect(view.range).toBeCloseTo(2, 2);
  expect(view.height).toBeGreaterThan(22.4);
  expect(view.pitch).toBeCloseTo(Math.atan(0.3), 5);
});

test("jumping up the west bastion stairs follows the slope without landing jolts", async ({ page }) => {
  await startAt(page, -42, 20, 29.5);
  await page.keyboard.down("ArrowUp");
  try {
    await page.waitForFunction(() => window.__kordi!.pos.z <= 28.9);
    await page.keyboard.down("Space");
    const climb = await page.evaluate(() => new Promise<{ jump: number; rise: number; biggestStep: number }>((resolve) => {
      const start = window.__kordi!.walkView!.height;
      let previous = start, biggestStep = 0, jump = 0;
      function sample() {
        const { pos, walkView } = window.__kordi!;
        const floor = 20.125 + (29 - pos.z) * 0.5;
        jump = Math.max(jump, pos.y - floor);
        const height = walkView!.height;
        biggestStep = Math.max(biggestStep, Math.abs(height - previous));
        previous = height;
        if (pos.z > 24.5) requestAnimationFrame(sample);
        else resolve({ jump, rise: height - start, biggestStep });
      }
      sample();
    }));
    expect(climb.jump).toBeGreaterThan(0.35);
    expect(climb.rise).toBeGreaterThan(1.5);
    // A 50 ms simulation step at walking speed climbs just over 0.1 units.
    expect(climb.biggestStep).toBeLessThan(0.2);
  } finally {
    await page.keyboard.up("Space");
    await page.keyboard.up("ArrowUp");
  }
});

test("turn 180 degrees at the store, clear the wall and walk in the new view direction", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "citadel");
  const view = () => page.evaluate(() => window.__kordi!.keepView!);
  const initial = await view();
  const canvas = (await page.locator("canvas").first().boundingBox())!;
  async function turn(dx: number, dy = 0) {
    const x = canvas.x + canvas.width / 2 - dx / 2;
    const y = canvas.y + canvas.height / 2 - dy / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 12 });
    await page.mouse.up();
  }

  await page.keyboard.down("w");
  try {
    // A blocked movement step is discarded. On a slow renderer the final
    // gap can be a few centimetres wider than the collision radius.
    await page.waitForFunction(() => window.__kordi!.pos.z <= 45.51);
    await expect.poll(() => page.evaluate(async () => {
      const z = window.__kordi!.pos.z;
      await new Promise(requestAnimationFrame);
      return window.__kordi!.pos.z === z;
    })).toBe(true);
  } finally {
    await page.keyboard.up("w");
  }
  const atWall = await where(page);
  await turn(-349);
  await turn(-349);
  await expect.poll(async () => (await view()).yaw).toBeCloseTo(Math.PI, 2);
  const close = await view();
  expect(close.distance).toBeLessThan(0.5);
  expect(close.zoom).toBe(initial.zoom);
  expect(close.scale).toBe(initial.scale);
  const walk = await page.evaluate(() => window.__kordi!.walkView!);
  expect(atWall.z - walk.range).toBeCloseTo(45.18, 2);
  expect(walk.height).toBeGreaterThan(atWall.y + 2.5);
  expect(walk.feet).toBe(0);
  expect(close.pitch).toBeCloseTo(initial.pitch);
  expect((await where(page)).z).toBeCloseTo(atWall.z, 1);

  await turn(349, -90);
  await expect.poll(async () => (await view()).yaw).toBeCloseTo(Math.PI / 2, 2);
  expect((await view()).pitch).toBeLessThan(0);
  await expect.poll(async () => (await view()).distance).toBeCloseTo(initial.distance, 4);
  expect((await view()).zoom).toBe(initial.zoom);
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(() => window.__kordi!.pos.x < -1.1, null, { timeout: 10_000 });
  } finally {
    await page.keyboard.up("w");
  }
  expect((await where(page)).z).toBeCloseTo(atWall.z, 1);
  expect(errors).toEqual([]);
});
