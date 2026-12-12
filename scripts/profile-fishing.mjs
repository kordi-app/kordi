/**
 * Run "node scripts/profile-fishing.mjs" from the client on an idle machine.
 * Compare medians with the same Node version. These measure CPU work, not FPS.
 */
import { createHash } from "node:crypto";
import { createServer } from "vite";

const source = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});

function measure(name, iterations, run) {
  const times = [];
  let checksum = 0;
  for (let round = 0; round < 8; round++) {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) checksum += run(i);
    if (round > 0) times.push((performance.now() - start) * 1000 / iterations);
  }
  if (!Number.isFinite(checksum)) throw new Error(`Invalid result for ${name}`);
  console.log(name, times.sort((a, b) => a - b)[3].toFixed(2), "µs per call");
}

try {
  const load = path => source.ssrLoadModule(`/src/widgets/piano-world/${path}.ts`);
  const { isFishingWater } = await load("engine/hall-shore");
  const { oceanShadowPose, visibleSchool, schoolNear, SHADOW_CACHE_RADIUS } = await load("fishing-water");
  const { planEncounter } = await load("lib/fishing-encounter");
  const at = Date.UTC(2026, 11, 8, 3);
  const sites = [
    ["front", -2.5, 51.8], ["north", 16, -80], ["front", 14, 48], ["stream", 49, 0],
  ].map(([site, x, z]) => {
    const water = p => isFishingWater(site === "stream", p);
    return { site, x, z, water, cached: visibleSchool(site, { x, z }, at),
      exact: schoolNear(site, { x, z }, SHADOW_CACHE_RADIUS, at, water) };
  });
  const pose = { x: 0, z: 0, facing: 0 };
  function swim(i, mode) {
    let sum = 0;
    for (const fish of sites[i % sites.length][mode]) {
      oceanShadowPose(fish, at + i * 17, fish.water, pose);
      sum += pose.x + pose.z + pose.facing;
    }
    return sum;
  }
  function scan(i) {
    const { site, x, z, water } = sites[i % sites.length];
    const target = { x: x + Math.sin(i) * 3, z: z + (site === "north" ? -1 : 1) * (4 + i % 5) };
    let seed = i * 17 + 1;
    const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
    return planEncounter(site, target, at + i * 17321, "basic", false, {}, 0, false, water, random);
  }
  const hash = createHash("sha256");
  for (let i = 0; i < 1500; i++) {
    const result = swim(i, "cached");
    if (result !== swim(i, "exact")) throw new Error(`School mismatch at sample ${i}`);
    hash.update(JSON.stringify([result, scan(i)]));
  }
  console.log("Replay digest", hash.digest("hex"));
  measure("School poses (full terrain checks)", 12000, i => swim(i, "exact"));
  measure("School poses (cached)", 12000, i => swim(i, "cached"));
  measure("Guest encounter", 1300, i => scan(i).bite);
} finally {
  await source.close();
}
