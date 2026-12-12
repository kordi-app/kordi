import { expect, test } from "@playwright/test";
import { COURSES } from "../src/widgets/piano-world/engine/course";
import { collectErrors, jumpUntilUp, openWorld, seedGuest, teleport, where } from "./world";

for (const id of ["lagoon", "clockwork", "symphony"] as const) {
  test(id + " awards a guest clear without a time", async ({ page }) => {
    const errors = collectErrors(page);
    const course = COURSES[id];
    await seedGuest(page, { bests: { clouds: 60000, night: 60000, ruins: 60000,
      ...(id !== "lagoon" && { lagoon: 60000 }), ...(id === "symphony" && { clockwork: 60000 }) } });
    await openWorld(page,id);
    await jumpUntilUp(page);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
    await expect(page.getByText("최고 기록", { exact: true })).toHaveCount(0);
    for (const p of course.platforms.filter((p,i) => i === 0 || p.part !== undefined || p.kind === "goal")) {
      await teleport(page, { x: p.x, y: p.y, z: p.z });
      await expect.poll(async () => (await where(page)).y).toBeCloseTo(p.y);
    }
    await expect.poll(() => page.evaluate(id => localStorage.getItem("kordi:v1:world.cleared."+id), id)).toBe("true");
    expect(await page.evaluate(id => localStorage.getItem("kordi:v1:world.course-best."+id),id)).toBeNull();
    if (id === "symphony") {
      await expect(page.getByText("♫ 4/4")).toBeVisible();
      const voices = await page.evaluate(()=>window.__kordi!.voices.map(v => v.id));
      expect(voices).toEqual(expect.arrayContaining(["crystal","harp","violin","drum"]));
    }
    expect(errors).toEqual([]);
  });
}

test.describe("mobile encore", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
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
