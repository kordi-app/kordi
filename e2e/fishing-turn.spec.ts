import { expect, test } from "@playwright/test";
import { openWorld, teleport, walkUntilMoved } from "./world";

test("the barracuda swims through the turn before crossing back past the front pier", async ({ page }) => {
  const start = 1796749200000 + 65600;
  await page.clock.setFixedTime(start);
  await openWorld(page, "hall");
  await teleport(page, {x:-9.4, y:.067, z:50.3});
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.x)).toBeCloseTo(-9.4);
  await walkUntilMoved(page, "ArrowDown", .7);
  await page.getByRole("button", {name:/피아노 앞바다 낚시/}).click();
  await page.waitForTimeout(750);
  const trace = await page.evaluate(async at => {
    const seam = window.__kordi!;
    const initial = performance.now();
    const stamp = Date.now;
    Date.now = () => at + Math.round(performance.now() - initial);
    let previous: { x: number; z: number; yaw: number } | undefined;
    const result = { steps: 0, visible: 0, backwards: 0, travel: 0, pivot: 0, rotation: 0 };
    seam.traceShadow = "-3:14";
    seam.onShadow = (fish,x,z,fx,fz) => {
      if (fish !== "barracuda") return;
      const yaw = Math.atan2(fx, fz);
      if (previous) {
        const dx = x-previous.x, dz = z-previous.z;
        if (dx*fx + dz*fz < -1e-6) result.backwards++;
        const angle = Math.abs(Math.atan2(Math.sin(yaw-previous.yaw), Math.cos(yaw-previous.yaw)));
        result.rotation += angle;
        if (Math.hypot(dx, dz) < 1e-5) result.pivot += angle;
        result.travel += Math.hypot(dx,dz);
        result.steps++;
        const screen = seam.projectFishingPoint?.({x, y:0, z});
        if (screen && screen.x > 0 && screen.x < innerWidth && screen.y > 0 && screen.y < innerHeight) result.visible++;
      }
      previous = {x,z,yaw};
    };
    await new Promise(resolve => setTimeout(resolve, 8000));
    Date.now = stamp;
    delete seam.traceShadow;
    delete seam.onShadow;
    return result;
  }, start);
  expect(trace.visible).toBeGreaterThan(10);
  await test.info().attach("matrix trace", {body: JSON.stringify(trace), contentType:"application/json"});
  expect(trace.steps).toBeGreaterThan(10);
  expect(trace.travel).toBeGreaterThan(.3);
  expect(trace.rotation).toBeGreaterThan(.3);
  expect(trace.pivot).toBeLessThan(.25);
  expect(trace.backwards).toBe(0);
});
