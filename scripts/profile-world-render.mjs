/**
 * Time the first world frame and count GPU work in a few fixed views.
 * firstFrameMs runs from navigation to the animation frame following the
 * first on-screen draw. Optional models can still be loading then.
 *
 * Start the app with NEXT_PUBLIC_DEBUG_SEAM=1, then run
 *   node scripts/profile-world-render.mjs http://localhost:3456 high
 *   node scripts/profile-world-render.mjs http://localhost:3456 low citadel
 *
 * Compare counts at the same URL, quality, viewport and hardware. rAF times
 * are capped by refresh rate and are not a prediction of FPS on another device.
 */
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3456";
const quality = process.argv[3] ?? "high";
const region = process.argv[4] ?? "hall";
const views = {
  hall: [["plaza", 0, 5, 0], ["aquarium", 11.8, 32.5, 0], ["shore", -2.5, 50.9, .067]],
  citadel: [["gate", 0, 51, 12], ["lighthouse", 51, -52, 55], ["canal", 19, 34, 0], ["garden", -24, -38, 52]],
};
if (!Object.hasOwn(views, region)) throw new Error("Choose hall or citadel");

const browser = await chromium.launch({
  args: process.platform === "darwin"
    ? ["--enable-webgl", "--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=metal"]
    : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => {
    const work = { screen: 0, offscreen: 0, smallTarget: 0, triangles: 0 };
    const states = new WeakMap();
    const state = (gl) => {
      let render = states.get(gl);
      if (!render) {
        render = { offscreen: false, width: 0, height: 0 };
        states.set(gl, render);
      }
      return render;
    };

    const prototype = WebGL2RenderingContext.prototype;
    const bind = prototype.bindFramebuffer;
    prototype.bindFramebuffer = function (target, framebuffer) {
      if (target !== this.READ_FRAMEBUFFER) state(this).offscreen = Boolean(framebuffer);
      return Reflect.apply(bind, this, arguments);
    };
    const viewport = prototype.viewport;
    prototype.viewport = function (x, y, width, height) {
      Object.assign(state(this), { width, height });
      return Reflect.apply(viewport, this, arguments);
    };
    for (const [name, vertices, instances] of [
      ["drawArrays", 2, -1], ["drawElements", 1, -1],
      ["drawArraysInstanced", 2, 3], ["drawElementsInstanced", 1, 4],
    ]) {
      const original = prototype[name];
      prototype[name] = function (...args) {
        const render = state(this);
        work[render.offscreen ? "offscreen" : "screen"]++;
        if (!render.offscreen && work.screen === 1) {
          requestAnimationFrame(() => { window.firstFrameMs = Math.round(performance.now()); });
        }
        if (render.offscreen && render.width < 700 && render.height < 480) work.smallTarget++;
        if (args[0] === this.TRIANGLES) work.triangles += (args[vertices] / 3) * (instances < 0 ? 1 : args[instances]);
        return Reflect.apply(original, this, args);
      };
    }

    window.measureWorld = (duration) => new Promise((resolve) => {
      const start = performance.now();
      const before = { ...work };
      const elapsed = [];
      let last = start;
      function tick(now) {
        if (now > last) elapsed.push(now - last);
        last = now;
        if (now - start < duration) {
          requestAnimationFrame(tick);
          return;
        }
        elapsed.sort((a, b) => a - b);
        const frames = elapsed.length;
        const average = Object.fromEntries(Object.entries(work).map(([key, value]) =>
          [key, +((value - before[key]) / frames).toFixed(2)]));
        resolve({
          frames,
          medianMs: +elapsed[Math.floor(frames * .5)].toFixed(2),
          p90Ms: +elapsed[Math.floor(frames * .9)].toFixed(2),
          ...average,
        });
      }
      requestAnimationFrame(tick);
    });
  });

  const url = new URL("/ko", origin);
  url.search = new URLSearchParams({ region, quality });
  await page.goto(url.href);
  await page.waitForFunction((id) => window.__kordi?.region === id && window.firstFrameMs, region, { timeout: 120_000 });
  const firstFrameMs = await page.evaluate(() => window.firstFrameMs);
  const samples = {};
  for (const [name, x, z, y] of views[region]) {
    await page.evaluate((point) => { window.__kordi.teleport = point; }, { x, y, z });
    await page.waitForFunction(({ x, z }) => Math.hypot(window.__kordi.pos.x - x, window.__kordi.pos.z - z) < .6, { x, z });
    await page.waitForTimeout(1500); // exclude the camera's settle and the first upload of meshes
    samples[name] = await page.evaluate(() => window.measureWorld(2700));
  }
  console.log(JSON.stringify({ region, quality, firstFrameMs, samples }, null, 2));
} finally {
  await browser.close();
}
