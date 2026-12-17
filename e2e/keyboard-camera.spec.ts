import { expect, test } from "@playwright/test";
import { HALL_PIERS } from "../src/widgets/piano-world/engine/hall-pier";
import { DRUMS } from "../src/widgets/piano-world/engine/island";
import { KEYS } from "../src/widgets/piano-world/engine/layout";
import { jumpUntilUp, openWorld, teleport, where } from "./world";

const middleC = KEYS.find((key) => key.midi === 60)!;
const cSharp = KEYS.find((key) => key.midi === 61)!;

for (const region of ["hall", "neon"]) {
  test(`${region} keeps the camera level from the plaza across white and black keys`, async ({ page }) => {
    await openWorld(page, region);
    const start = await page.evaluate(() => window.__kordi!.walkView!);
    await teleport(page, { x: middleC.x, z: cSharp.z, y: 0 });
    await page.waitForFunction(() => !window.__kordi!.teleport && window.__kordi!.pos.y > 0.35);
    await page.keyboard.down("ArrowRight");
    try {
      await page.waitForFunction(() => window.__kordi!.pos.y > 0.45, undefined, { timeout: 5000 });
    } finally {
      await page.keyboard.up("ArrowRight");
    }
    const after = await page.evaluate(() => window.__kordi!.walkView!);
    expect(after.height).toBeCloseTo(start.height, 6);
    expect(after.targetY).toBeCloseTo(start.targetY, 6);
    const steps = await page.evaluate(() => window.__kordi!.steps.map((s) => s.midi));
    expect(steps).toEqual(expect.arrayContaining([60, 61]));
  });
}

test("a drum launches the player and sounds without lifting or dropping the camera", async ({ page }) => {
  await openWorld(page, "hall");
  const drum = DRUMS[0];
  await teleport(page, { x: drum.x - drum.r - 1.5, y: 0, z: drum.z });
  await page.waitForFunction(() => !window.__kordi!.teleport);
  const start = await page.evaluate(() => window.__kordi!.walkView!);
  await page.keyboard.down("ArrowRight");
  try {
    await page.keyboard.down("Space");
    const trace = await page.evaluate(async ({ height, targetY }) => {
      const world = window.__kordi!;
      let apex = 0, shift = 0;
      const deadline = performance.now() + 5000;
      do {
        if (performance.now() > deadline) throw new Error("Drum jump did not land");
        await new Promise(requestAnimationFrame);
        const view = world.walkView!;
        apex = Math.max(apex, world.pos.y);
        shift = Math.max(shift, Math.abs(view.height - height), Math.abs(view.targetY - targetY));
      } while (world.airborne || apex === 0);
      return { apex, shift, x: world.pos.x, y: world.pos.y, beat: world.voices.find(v => v.id === "drum") };
    }, start);
    expect(trace.beat?.midi).toBe(drum.midi);
    expect(trace.apex).toBeGreaterThan(4);
    expect(trace.x).toBeGreaterThan(drum.x + drum.r);
    expect(trace.y).toBeCloseTo(0);
    expect(trace.shift).toBeCloseTo(0, 5);
    expect(await page.evaluate(() => window.__kordi!.walkView!.height)).toBeCloseTo(start.height, 5);
  } finally {
    await page.keyboard.up("Space");
    await page.keyboard.up("ArrowRight");
  }
});

test("the beach, pier boards and rope rails keep one camera height through jumps", async ({ page }) => {
  await openWorld(page, "hall");
  const view = () => page.evaluate(() => window.__kordi!.walkView!);
  const start = await view();
  for (const pier of HALL_PIERS) {
    const midX = (pier.x + pier.approachX) / 2;
    const midZ = (pier.z + pier.approachZ) / 2;
    const rail = pier.width / 2 - 0.12;
    for (const across of [0, -rail, rail]) {
      const y = across === 0 ? 0.067 : 0.68;
      await teleport(page, { x: midX - pier.outZ * across, y, z: midZ + pier.outX * across });
      await page.waitForFunction(() => !window.__kordi!.teleport);
      await expect.poll(async () => (await where(page)).y).toBeCloseTo(y);
      expect((await view()).height).toBeCloseTo(start.height, 5);
    }
    await jumpUntilUp(page);
    expect((await view()).targetY).toBeCloseTo(start.targetY, 5);
    await page.waitForFunction(() => !window.__kordi!.airborne);
    expect((await view()).height).toBeCloseTo(start.height, 5);
  }
});

for (const region of ["hall", "clouds"]) {
  test(`dragging in ${region} turns the view and walking follows it without changing elevation`, async ({ page }) => {
    await openWorld(page, region);
    const view = () => page.evaluate(() => window.__kordi!.walkView!);
    const initial = await view();
    const canvas = (await page.locator("canvas").first().boundingBox())!;
    const x = canvas.x + canvas.width / 2, y = canvas.y + canvas.height / 2;
    await page.mouse.click(x, y);
    await page.mouse.move(x + 175, y);
    expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
    expect((await view()).yaw).toBeCloseTo(initial.yaw, 6);
    await page.mouse.down();
    await page.mouse.move(x - 174, y + 60, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await view()).yaw).toBeCloseTo(Math.PI / 2, 2);
    const before = await where(page);
    await page.keyboard.down("w");
    try {
      await page.waitForFunction((x) => window.__kordi!.pos.x < x - 1, before.x, { timeout: 5000 });
    } finally {
      await page.keyboard.up("w");
    }
    expect((await where(page)).z).toBeCloseTo(before.z, 1);
    const after = await view();
    expect(after.height).toBeCloseTo(initial.height, 6);
    expect(after.range).toBeCloseTo(initial.range, 6);
    expect(after.pitch).toBeCloseTo(initial.pitch, 6);
  });
}

test("the aquarium sign follows a full turn without intercepting camera input", async ({ page }) => {
  await openWorld(page, "hall");
  const sign = page.getByText("그랜드홀 수족관", { exact: true });
  await expect(sign).toBeAttached();
  await expect(sign).toBeHidden();
  const canvas = (await page.locator("canvas").first().boundingBox())!;
  const x = canvas.x + canvas.width / 2, y = canvas.y + canvas.height / 2;
  const start = await where(page);
  async function turnAround() {
    for (let step = 0; step < 2; step++) {
      await page.mouse.move(x - 175, y);
      await page.mouse.down();
      await page.mouse.move(x + 174, y, { steps: 10 });
      await page.mouse.up();
    }
  }
  await turnAround();
  await expect(sign).toBeVisible();
  // Approach the cabinet so the label is inside the small test viewport.
  await teleport(page, { x: 11.8, y: 0, z: 17 });
  await expect(sign).toBeInViewport();
  await expect(sign).toHaveCSS("pointer-events", "none");
  await teleport(page, { x: start.x, y: start.y, z: start.z });
  await turnAround();
  await expect(sign).toBeHidden();
});
