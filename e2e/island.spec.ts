import { expect, test } from "@playwright/test";
import { ALTAR, DAIS_STEPS, ILLUSORY_ARRIVAL } from "../src/widgets/piano-world/engine/cave";
import { STAIRS } from "../src/widgets/piano-world/engine/island";
import { collectErrors, jumpUntilUp, openWorld, seedGuest, teleport, waitForRegion, walkUntilMoved, where } from "./world";

/**
 * The island (the grand hall) and the secret behind its cliff, in one visit:
 * the island's first frame is the slowest thing these tests do on a CPU
 * renderer (it compiles every shader on the island), so it's paid once.
 *
 * As a guest wearing the cosmic crown: walk and jump on the island, sit before
 * the dreaming statue and step the music box's tune back together, come home
 * by its winding key, walk into the illusory wall, come into the cave under
 * its banner, take the necklace on reaching the altar, and come out again.
 */
test("the island: the statue's music box, then through the illusory wall to the necklace", async ({ page }) => {
  test.slow(); // the island's first frame is slow on a CPU renderer
  const errors = collectErrors(page);
  await seedGuest(page, { bests: { clouds: 60_000, night: 90_000 } });
  await openWorld(page, "hall");

  await test.step("walk and jump on the island", async () => {
    await walkUntilMoved(page, "KeyW");
    await jumpUntilUp(page);
  });

  await test.step("pet the cat three times and it shows the way to its spot", async () => {
    // engine/cat-walk.ts SECRET_SPOT
    const spot = { x: -11, z: 30 };
    const catToSpot = async () => {
      const cat = await page.evaluate(() => window.__kordi!.cat!);
      return Math.hypot(cat.x - spot.x, cat.z - spot.z);
    };
    const before = await catToSpot();
    for (let i = 0; i < 3; i++) {
      // stand right by it (it wanders the keys) and pet it
      const cat = await page.evaluate(() => window.__kordi!.cat!);
      await teleport(page, { x: cat.x, y: 0.5, z: cat.z + 0.8 });
      await page.waitForTimeout(400);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(1_800); // it holds still while it's petted
    }
    await expect(page.getByText("고양이가 꼬리를 세우고 어딘가로 걸어가요", { exact: false })).toBeVisible();
    await expect.poll(catToSpot, { timeout: 20_000 }).toBeLessThan(before - 3);
  });

  await test.step("sit before the dreaming statue and it takes you into the music box", async () => {
    // engine/statue.ts: the mirror stone lies in front of the statue (76, −44)
    const mirror = { x: 76, y: 0.14, z: -39.4 };
    // standing on the mirror stone does nothing
    await teleport(page, mirror);
    await page.waitForTimeout(3_000);
    expect(await where(page)).toMatchObject({ region: "hall", x: mirror.x });
    // sitting on it does (the statue opens its eyes, then the dream takes you)
    await page.getByRole("button", { name: "앉기" }).click();
    await expect(page.getByText("석상이 천천히 눈을 떠요…")).toBeVisible();
    await waitForRegion(page, "musicbox");
    await expect(page.getByText("오르골 속", { exact: true }).last()).toBeVisible();
    await expect(page.getByText("석상이 꾸던 꿈이에요", { exact: false })).toBeVisible();
  });

  await test.step("step the tune's opening phrase on the comb, and the box plays again", async () => {
    // engine/music-box.ts: tooth i is at x = (i − 3.5) × 1.6; the comb's base lies in front of the teeth
    const toothX = (i: number) => (i - 3.5) * 1.6;
    const voicesFrom = await page.evaluate(() => window.__kordi!.voices.length);
    // "twinkle, twinkle, little star": C C G G A A G — each step comes onto the tooth from the base
    for (const tooth of [0, 0, 4, 4, 5, 5, 4]) {
      await teleport(page, { x: toothX(tooth), y: 0.3, z: -1.5 });
      await page.waitForTimeout(500);
      await teleport(page, { x: toothX(tooth), y: 0.5, z: -4.6 });
      await page.waitForTimeout(700);
    }
    await expect(page.getByText("오르골이 노래를 되찾았어요", { exact: false })).toBeVisible();
    // every step rang its tooth
    const rung = await page.evaluate((from) => window.__kordi!.voices.slice(from).map((v) => v.midi), voicesFrom);
    expect(rung.slice(0, 7)).toEqual([84, 84, 91, 91, 93, 93, 91]);
  });

  await test.step("leave by the winding key and come out in front of the statue", async () => {
    // the portal home (engine/music-box.ts MUSICBOX_HOME)
    await teleport(page, { x: 8, y: 0, z: 5.4 });
    await waitForRegion(page, "hall");
    // off the mirror stone, and it doesn't take you straight back
    await page.waitForTimeout(4_000);
    const back = await where(page);
    expect(back.region).toBe("hall");
    expect(Math.hypot(back.x - 76, back.z + 39.4)).toBeGreaterThan(1.7);
    expect(Math.hypot(back.x - 76, back.z + 44)).toBeLessThan(9.5);
  });

  await test.step("walk into the illusory wall", async () => {
    // pressed up against the cliff where the wall isn't (engine/cave.ts ILLUSORY_WALL)
    await teleport(page, { x: -75, y: 0, z: -45.5 });
    await waitForRegion(page, "cave");
    await expect(page.getByText("별이 잠든 동굴", { exact: true }).last()).toBeVisible();
    await expect(page.getByText("우주의 왕관이 잠든 별들을 깨워요")).toBeVisible();
  });

  await test.step("take the necklace on the first approach and return outside the cave", async () => {
    // The edge of the third step is high enough without approaching the pedestal again.
    const step = DAIS_STEPS[DAIS_STEPS.length - 2];
    await teleport(page, { x: ALTAR.x, y: step.top, z: ALTAR.z + step.half - 0.05 });
    await expect(page.getByText("황금 목걸이", { exact: true })).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => localStorage.getItem("kordi:v1:world.necklace"))).toBe("true");
    await waitForRegion(page, "hall");
    const back = await where(page);
    expect(Math.hypot(back.x - ILLUSORY_ARRIVAL.x, back.z - ILLUSORY_ARRIVAL.z)).toBeLessThan(1);
  });

  expect(errors).toEqual([]);
});

test("walking behind trees and bell tower posts never pulls the camera in", async ({ page }) => {
  await openWorld(page, "hall");
  const start = await page.evaluate(() => window.__kordi!.walkView!);
  expect(start.range).toBeCloseTo(14);
  for (const [x, z] of [[-7.25, -27.5], [3.58, -59.6], [3.4, -34], [-2.75, -50.8]]) {
    await teleport(page, { x, y: 0, z });
    await page.waitForFunction(() => !window.__kordi!.teleport);
    await page.keyboard.down("ArrowLeft");
    try {
      const frames = await page.evaluate(async () => {
        const samples = [];
        for (let i = 0; i < 12; i++) {
          await new Promise(requestAnimationFrame);
          samples.push(window.__kordi!.walkView!);
        }
        return samples;
      });
      for (const view of frames) {
        expect(view.range).toBeCloseTo(start.range, 5);
        expect(view.pitch).toBeCloseTo(start.pitch, 5);
        expect(view.scale).toBeCloseTo(start.scale, 5);
        expect(view.feet).toBeCloseTo(0, 5);
      }
    } finally {
      await page.keyboard.up("ArrowLeft");
    }
  }
});

test("the face marker needs substantial cover", async ({ page }) => {
  await openWorld(page, "hall");
  const marker = () => page.evaluate(() => window.__kordi?.markerVisible);
  const openPlaza = { x: 4, z: 3.85 };
  const lamp = { x: 30, z: 2.8 };
  for (const partial of [openPlaza, lamp]) {
    // Start hidden behind the crown to verify that the marker also switches off again.
    await teleport(page, { x: -4.66, y: 0, z: -23.4 });
    await expect.poll(marker).toBe(true);
    await teleport(page, { ...partial, y: 0 });
    await page.waitForTimeout(1500); // allow the follow camera to settle behind Kordi
    await expect.poll(marker).toBe(false);
  }

  // On the first lap behind the bell tower the second lap sits directly over Kordi.
  const rearTread = STAIRS[15];
  await teleport(page, { x: rearTread.x, y: rearTread.top, z: rearTread.z });
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(rearTread.top);
  await page.waitForTimeout(1800);
  await expect.poll(marker).toBe(false);
});

test("the storm temple crown orbits five flames and lights the hall", async ({ page }) => {
  const errors = collectErrors(page);
  await seedGuest(page, { bests: { clouds: 60_000, night: 90_000, ruins: 120_000 } });
  await openWorld(page, "hall");
  const fire = () => page.evaluate(() => window.__kordi?.crownFire);
  await expect.poll(async () => (await fire())?.count).toBe(5);
  const first = (await fire())!;
  expect(first.light).toBeGreaterThan(0);
  await expect.poll(async () => Math.abs((await fire())!.x - first.x)).toBeGreaterThan(.05);
  expect(errors).toEqual([]);
});
