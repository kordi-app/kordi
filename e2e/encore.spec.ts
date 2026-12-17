import { expect, test, type Page } from "@playwright/test";
import { COURSES } from "../src/widgets/piano-world/engine/course";
import { CAVE_PORTAL } from "../src/widgets/piano-world/engine/island";
import { REGIONS } from "../src/widgets/piano-world/engine/regions";
import { collectErrors, jumpUntilUp, openWorld, seedGuest, teleport, waitForRegion, where } from "./world";

async function expectHallView(page: Page) {
  const view = await page.evaluate(() => window.__kordi!.walkView!);
  const [, height, range] = REGIONS.hall.camera;
  expect(view.height).toBeCloseTo(height, 5);
  expect(view.range).toBeCloseTo(range, 5);
  expect(view.targetY).toBeCloseTo(.6, 5);
}

for (const id of ["clouds", "night", "ruins"] as const) {
  test(id + " advances without playing a platform note", async ({ page }) => {
    await seedGuest(page, { bests: { clouds: 1, night: 1 } });
    await openWorld(page, id);
    await expectHallView(page);
    const p = COURSES[id].platforms.find((step,i) => i > 0 && step.kind === "rest")!;
    await teleport(page, { x: p.x, y: p.y, z: p.z });
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(p.y);
    await expect(page.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow", "0");
    expect(await page.evaluate(() => window.__kordi!.steps)).toEqual([]);
  });
}

for (const id of ["lagoon", "clockwork", "symphony"] as const) {
  test(id + " awards a guest clear without a time", async ({ page }) => {
    const errors = collectErrors(page);
    const course = COURSES[id];
    await seedGuest(page, { bests: { clouds: 60000, night: 60000, ruins: 60000,
      ...(id !== "lagoon" && { lagoon: 60000 }), ...(id === "symphony" && { clockwork: 60000 }) } });
    await openWorld(page,id);
    await jumpUntilUp(page);
    await expectHallView(page);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
    await expect(page.getByText("최고 기록", { exact: true })).toHaveCount(0);
    for (const p of course.platforms.filter((p,i) => i === 0 || p.part !== undefined || p.kind === "goal")) {
      await teleport(page, { x: p.x, y: p.y, z: p.z });
      await expect.poll(async () => (await where(page)).y).toBeCloseTo(p.y);
    }
    await expect.poll(() => page.evaluate(id => localStorage.getItem("kordi:v1:world.cleared."+id), id)).toBe("true");
    expect(await page.evaluate(id => localStorage.getItem("kordi:v1:world.course-best."+id),id)).toBeNull();
    const reward = { lagoon: "심해의 왕관", clockwork: "시간의 군주", symphony: "천상의 지휘자" }[id];
    const notice = page.locator("[data-world-item]");
    await expect(notice).toContainText("모자 획득");
    await expect(notice).toContainText(reward);
    if (id === "symphony") {
      await expect(page.getByText("✦ 4/4")).toBeVisible();
      const voices = await page.evaluate(()=>window.__kordi!.voices.map(v => v.id));
      expect(voices.filter(id => ["crystal","harp","violin","drum"].includes(id))).toEqual([]);
    }
    expect(await page.evaluate(() => window.__kordi!.steps)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const target of ["clouds", "lagoon"] as const) {
  test("the waterfall leads straight to " + target, async ({ page }) => {
    if (target === "lagoon") {
      await page.addInitScript(() => {
        localStorage.setItem("kordi:v1:world.last-course.guest", '"night"');
        for (const id of ["clouds", "night", "ruins"]) localStorage.setItem("kordi:v1:world.cleared." + id, "true");
      });
    }
    await openWorld(page, "hall");
    await teleport(page, { ...CAVE_PORTAL, y: 0 });
    await waitForRegion(page, target);
    await expect(page.getByRole("button", { name: /단계부터 이어 하기/ })).toHaveCount(0);
    await page.reload();
    await waitForRegion(page, target);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
  });
}

test.describe("mobile encore", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("the waterfall starts the last unlocked stage with no stars or reward", async ({ page }) => {
    await seedGuest(page, { bests: { clouds: 1, night: 1, ruins: 1, lagoon: 1, clockwork: 1 } });
    await openWorld(page, "hall");
    await teleport(page, { ...CAVE_PORTAL, y: 0 });
    await waitForRegion(page, "symphony");
    await expectHallView(page);
    await expect(page.getByText("✦ 0/4")).toBeVisible();
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
    expect(await page.evaluate(() => localStorage.getItem("kordi:v1:world.cleared.symphony"))).toBeNull();
  });

  for (const id of ["lagoon","clockwork","symphony"] as const) {
    test(id + " responds to touch jumps", async ({page,context}) => {
      const errors = collectErrors(page);
      await seedGuest(page, { bests: { clouds:60000,night:60000,ruins:60000,lagoon:60000,clockwork:60000,symphony:60000 } });
      await openWorld(page,id);
      const jump = page.getByRole("button", { name: "점프", exact: true });
      await expect(jump).toBeInViewport({ratio:1});
      const box = (await jump.boundingBox())!;
      const session = await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      await page.waitForFunction(()=>window.__kordi!.pos.y>.65);
      await session.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
      await expect.poll(async()=>(await where(page)).y).toBeCloseTo(0);
      if (process.env.COURSE_SCREENSHOTS) {
        await page.screenshot({path: test.info().outputPath(id+"-mobile.png")});
      }
      expect(errors).toEqual([]);
    });
  }
});
