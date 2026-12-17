import ko from "../src/shared/config/messages/ko.json";
import { openPier, seedGuestLine } from "./fishing-fixtures";
import { expect, test, type Page } from "@playwright/test";
import { WARP_STONES } from "../src/widgets/piano-world/engine/island";
import { HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { isFishingWater } from "../src/widgets/piano-world/engine/hall-shore";
import { planEncounter, reelRange } from "../src/widgets/piano-world/lib/fishing-encounter";
import { FISH_BY_SITE, type FishingCast, type FishingLedger } from "../src/widgets/piano-world/lib/neon-fishing";
import { openWorld, teleport, waitForRegion, walkUntilMoved, where } from "./world";

async function hoverFishingPoint(page: Page, point: { x: number; y: number; z: number }) {
  const project = () => page.evaluate((p) => window.__kordi?.projectFishingPoint?.(p), point);
  await expect.poll(async () => {
    const screen = await project();
    return Boolean(screen && await page.evaluate(({ x, y }) => document.elementFromPoint(x, y) instanceof HTMLCanvasElement, screen));
  }).toBe(true);
  const screen = (await project())!;
  await page.mouse.move(screen.x, screen.y);
  return screen;
}

async function waitForCreekCamera(page: Page) {
  let previous: { x: number; y: number } | undefined;
  await expect.poll(async () => {
    const current = await page.evaluate(() => window.__kordi?.projectFishingPoint?.({ x: 49, y: 0.02, z: 4.6 }));
    const shift = current && previous ? Math.hypot(current.x - previous.x, current.y - previous.y) : Infinity;
    previous = current;
    return shift;
  }, { intervals: [150] }).toBeLessThan(0.5);
}

const landing = (page: Page) => page.evaluate(() => window.__kordi?.fishingView?.landing ?? null);

function readGuestLedger(page: Page) {
  return page.evaluate(() => new Promise<Pick<FishingLedger, "cast" | "replacements" | "basket">>((resolve, reject) => {
    const request = indexedDB.open("kordi-neon-fishing-v1");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("ledgers");
      const read = tx.objectStore("ledgers").get("guest");
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
      tx.oncomplete = () => db.close();
    };
  }));
}

async function readGuestCast(page: Page) {
  return (await readGuestLedger(page)).cast!;
}

test("two guest tabs share one line across shores and only the successful reel earns a catch", async ({
  page,
  context,
}) => {
  // Install the shared clock before either world starts rendering.
  const start = Date.now();
  const clock = (time: number) => context.clock.setFixedTime(time);
  await clock(start);
  const second = await context.newPage();
  await Promise.all([openWorld(page, "hall"), openWorld(second, "hall")]);
  const [north, front] = await Promise.all([openPier(page, true), openPier(second, false)]);
  const cast = { name: "낚싯줄 던지기" };
  const reel = { name: "줄 감기" };
  await expect(north.getByRole("button", cast)).toBeEnabled();
  await seedGuestLine(page, {
    id: "north-fixture", site: "north", fish: "smelt", started: start,
    bite: start + 5000, end: start + 6100, target: { x: 18, z: -86 },
  });
  const elsewhere = front.getByText(/종탑 북쪽 바다 낚시터에 줄을/);
  await expect(elsewhere).toBeVisible();
  await expect(front.getByRole("button", cast)).toBeDisabled();

  // Reopening also reads the original line. No focus change or ledger write occurs at expiry.
  await openWorld(second, "hall");
  await openPier(second, false);
  await expect(elsewhere).toBeVisible();

  // A temporary storage failure must not offer another cast or lose the original line.
  const restoreStorage = await second.evaluateHandle(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, version) => {
      if (name === "kordi-neon-fishing-v1") throw new DOMException("Storage unavailable", "UnknownError");
      return open(name, version);
    };
    window.dispatchEvent(new Event("focus"));
    return () => {
      Reflect.deleteProperty(indexedDB, "open");
    };
  });
  await expect(front.getByRole("alert")).toBeVisible();
  await expect(front.getByRole("button", cast)).toHaveCount(0);
  await restoreStorage.evaluate((restore) => restore());
  await restoreStorage.dispose();
  await front.getByRole("button", { name: "다시 시도" }).click();
  await expect(elsewhere).toBeVisible();
  await expect(front.getByRole("button", cast)).toBeDisabled();
  await clock(start + 60_000);
  await expect(front.getByText(/이전 낚시는 끝났어요/)).toBeVisible();
  await expect(front.getByRole("button", cast)).toBeEnabled();
  const frontBite = start + 65_000;
  await seedGuestLine(second, {
    id: "front-fixture", site: "front", fish: "clownfish", started: start + 60_000,
    bite: frontBite, end: frontBite + 1100, target: { x: -2, z: 58 },
  });
  await expect(front.getByText(/찌가 조금 흔들려도/)).toBeVisible();
  await expect(north.getByText(/피아노 앞바다 낚시터에 줄을/)).toBeVisible();

  await north.getByRole("button", { name: "닫기" }).click();
  const otherFront = await openPier(page, false);
  await expect(otherFront.getByRole("button", reel)).toBeEnabled();

  await clock(frontBite);
  await Promise.all(
    [otherFront, front].map((dialog) => expect(dialog.getByText("입질이다! 지금 감으세요!")).toBeVisible()),
  );
  // Each tab can submit the same cast ID before the other tab's notification arrives.
  await Promise.all(
    [page, second].map((tab) =>
      tab.evaluate(() => {
        const buttons = document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button');
        Array.from(buttons)
          .find((button) => button.getAttribute("aria-keyshortcuts") === "R")
          ?.click();
      }),
    ),
  );
  for (const dialog of [otherFront, front]) {
    await expect(dialog.getByText("어망 · 1마리")).toBeVisible();
    await expect(dialog.getByRole("button", cast)).toBeEnabled();
  }
  const results = await Promise.all([otherFront, front].map((dialog) => dialog.getByRole("status").innerText()));
  expect(results.filter((result) => result.includes("낚시 성공!"))).toHaveLength(1);
  expect(results.filter((result) => result.includes("이전 낚시는 끝났어요"))).toHaveLength(1);
});


test("the xylophone creek reels with R and shows a fresh-water catch in the scene", async ({ page }) => {
  const activity: string[] = [];
  await page.routeWebSocket(/\/ws\/world\?/, (socket) => {
    socket.onMessage((frame) => {
      const packet = JSON.parse(frame.toString());
      if (packet.t === "guestAction") activity.push(packet.kind + "/" + packet.detail);
    });
    socket.send(JSON.stringify({ t: "welcome", id: "guest", ch: 1, online: 1, region: "hall",
      players: [], guestVisits: true, guestActivity: true }));
  });
  await openWorld(page, "hall");
  const northStone = WARP_STONES.find(stone => stone.id === "tower")!;
  await teleport(page, { x: northStone.x, y: 0.5, z: northStone.z });
  await expect.poll(() => activity).toContain("wake/tower");
  await teleport(page, { x: 49, y: 0.5, z: 0 });
  await page.getByRole("button", { name: "실로폰 다리에서 낚시" }).click();

  const dialog = page.getByRole("dialog", { name: "실로폰 다리 개울" });
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await waitForCreekCamera(page);
  await expect.poll(() => landing(page)).not.toBeNull();
  await expect(page.locator("[data-fishing-aim]")).toHaveCount(0);
  const bridge = await hoverFishingPoint(page, { x: 49, y: 0.46, z: 0 });
  await expect.poll(() => landing(page)).toBeNull();
  await page.mouse.click(bridge.x, bridge.y);
  await expect(dialog.getByText(/바위, 땅, 다리에는/)).toBeVisible();

  await expect(dialog.getByRole("slider")).toHaveCount(0);
  const at = Date.UTC(2026, 11, 8, 3);
  await page.clock.setFixedTime(at);
  const food = dialog.getByRole("combobox", { name: "먹이" });
  await food.selectOption("bottom");
  await expect(food).toHaveValue("bottom");
  // Fix only this browser's guest sampling while exercising both playable outcomes.
  await page.evaluate(() => { Math.random = () => .9999; });
  const water = await hoverFishingPoint(page, { x: 52, y: 0.02, z: 3 });
  await expect.poll(() => landing(page)).not.toBeNull();
  const preview = (await landing(page))!;
  await page.mouse.click(water.x, water.y);
  await expect(dialog.getByRole("status")).toHaveAttribute("data-phase", "searching");
  await expect.poll(() => landing(page)).toBeNull();
  const clickedLine = await readGuestCast(page);
  expect(clickedLine.encounter).toMatchObject({ food: "bottom", outcome: "searching" });
  expect(clickedLine.target?.x).toBeCloseTo(preview.x, 1);
  expect(clickedLine.target?.z).toBeCloseTo(preview.z, 1);
  await page.clock.setFixedTime(clickedLine.bite);
  await expect.poll(async () => (await readGuestCast(page)).bite).toBe(clickedLine.bite + 2400);
  await expect(dialog.getByText(/입질이 없어요/)).toHaveCount(0);
  await expect(dialog.getByRole("status")).toHaveAttribute("data-phase", "searching");
  await expect(dialog.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  await expect.poll(() => landing(page)).toBeNull();
  await page.keyboard.press("r");
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await page.clock.setFixedTime(at);

  await expect(dialog.getByText(/줄을 걷었어요/)).toBeVisible();
  await food.selectOption("basic");
  await expect(food).toHaveValue("basic");
  await page.clock.setFixedTime(at - 2400);
  const creek = (p: { x: number; z: number }) => isFishingWater(true, p);
  await waitForCreekCamera(page);
  // Choose an actual fish under a visible marker. UI covers part of the creek on small screens.
  let expectedShadow: string | undefined;
  for (const z of [5, 6, 4, 7, 3]) {
    for (const x of [51, 50, 49, 52, 48]) {
      const screen = await page.evaluate(p => window.__kordi?.projectFishingPoint?.(p), { x, y: .02, z });
      if (!screen || !await page.evaluate(p => document.elementFromPoint(p.x, p.y) instanceof HTMLCanvasElement, screen)) continue;
      await page.mouse.move(screen.x, screen.y);
      const hit = await page.evaluate(() => new Promise<{ x: number; z: number } | null>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__kordi?.fishingView?.landing ?? null)));
      }));
      if (!hit) continue;
      const plan = planEncounter("stream", hit, at, "basic", false, {}, 0, false, creek, () => .26);
      if (plan.encounter.outcome !== "bite") continue;
      expectedShadow = plan.shadow;
      await page.mouse.click(screen.x, screen.y);
      break;
    }
    if (expectedShadow) break;
  }
  expect(expectedShadow, "a reachable fish at the creek").toBeTruthy();
  await expect(dialog.getByText(/찌를 지켜보세요/)).toBeVisible();
  // Force one miss, then allow a fish to approach the same float on the next scan.
  const waiting = await readGuestCast(page);
  await page.clock.setFixedTime(waiting.bite);
  await expect.poll(async () => (await readGuestCast(page)).bite).toBe(at + 860);
  await page.evaluate(() => { Math.random = () => .26; });
  await page.clock.setFixedTime(at + 860);
  await expect.poll(async () => (await readGuestCast(page)).shadow).toBe(expectedShadow);
  const line = await readGuestCast(page);
  expect(line.id).toBe(waiting.id);
  expect(line.encounter!.notice).toBeGreaterThan(3260);
  await page.clock.setFixedTime(line.started! + line.encounter!.notice);
  await expect(dialog.getByText(/찌가 조금 흔들려도/)).toBeVisible();
  expect(line.site).toBe("stream");
  expect(line.shadow).toBe(expectedShadow);
  expect(line.shadow).toBeTruthy();
  expect(line.encounter?.outcome).toBe("bite");
  const timings = reelRange(line.fish!);
  const pause = line.bite - line.started! - line.encounter!.arrival;
  expect(pause).toBeGreaterThanOrEqual(timings.pauseMin);
  expect(pause).toBeLessThanOrEqual(timings.pauseMax);
  await page.clock.setFixedTime(line.bite);
  await expect(dialog.getByText(/입질이다/)).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveAttribute("data-phase", "bite");
  await page.keyboard.press("r");
  await expect(page.locator("[data-fishing-catch]")).toContainText(ko.neonFishing[line.fish!]);
  await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.catchShownAt)).toBeDefined();
  const shownAt = await page.evaluate(() => window.__kordi!.fishingView!.catchShownAt!);
  await page.clock.setFixedTime(shownAt + 1600);
  await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBe(line.fish);
  await expect.poll(() => page.evaluate(() => {
    const { pos, fishingView: view } = window.__kordi!;
    if (!view) return -1;
    const toCamera = Math.atan2(view.cameraX - pos.x, view.cameraZ - pos.z);
    return Math.cos(view.heading - toCamera);
  })).toBeGreaterThan(0.95);
  let wideFrames = 0;
  await expect.poll(async () => {
    const distance = await page.evaluate(() => {
      const { pos, fishingView: view } = window.__kordi!;
      return view ? Math.hypot(view.cameraX - pos.x, view.cameraZ - pos.z) : 0;
    });
    // Check the settled shot, not the moment the camera passes through it.
    wideFrames = distance >= 7 && distance <= 7.3 ? wideFrames + 1 : 0;
    return wideFrames;
  }, { intervals: [150] }).toBeGreaterThanOrEqual(3);
  await page.clock.setFixedTime(shownAt + 4200);
  await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBeNull();
  await expect.poll(() => activity).toEqual(["wake/tower", "cast/stream", "cast/stream", "catch/" + line.fish]);
  const guide = dialog.getByRole("button", { name: /이곳의 어종/ });
  await expect(guide).toHaveAttribute("aria-expanded", "false");
  await guide.click();
  await expect(dialog.getByRole("button", { name: "낚시로 돌아가기" })).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByText(`발견 1/${FISH_BY_SITE.stream.length}`)).toBeVisible();
  await expect(dialog.getByRole("button", { pressed: true, name: ko.neonFishing[line.fish!] })).toBeVisible();
  await dialog.getByRole("button", { name: "1마리 기증" }).click();
  const inTank = () => page.evaluate(() => window.__kordi?.aquarium?.("stream"));
  await expect.poll(inTank).toContain(`donated-${line.fish}`);
  await openWorld(page, "hall");
  await expect.poll(inTank).toContain(`donated-${line.fish}`);
});

test("a waiting withdrawal cannot hook a fish and a slow catch never flashes an escape", async ({ page }) => {
  const start = Date.UTC(2026, 11, 8, 3, 10);
  await page.clock.setFixedTime(start);
  await openWorld(page, "hall");
  const pier = await openPier(page, false);
  const status = pier.getByRole("status");
  const line: FishingCast = {
    id: "withdraw", site: "front", fish: "clownfish", started: start,
    bite: start + 4000, end: start + 5200, target: { x: -2, z: 54 }, lure: { x: -1, z: 54 }, shadow: "-1:13",
    encounter: { version: 3, fish: "clownfish", outcome: "bite", food: "basic", notice: 300, arrival: 2800, taps: [] },
  };
  await page.clock.setFixedTime(start + 3500);
  await seedGuestLine(page, line);
  await expect(status).toContainText(/기다리세요/);
  // Move the clock over the threshold during the input task, before React can paint a bite.
  await page.evaluate(at => {
    const now = Date.now;
    try {
      Date.now = () => at;
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "r", code: "KeyR", cancelable: true }));
    } finally { Date.now = now; }
  }, line.bite + 10);
  await expect(status).toContainText(/줄을 걷었어요/);
  await expect(page.locator("[data-fishing-catch]")).toHaveCount(0);
  const missed = await readGuestLedger(page);
  expect(missed.replacements["-1:13"].generation).toBe(1);
  expect(missed.basket.clownfish).toBe(0);

  await page.clock.setFixedTime(line.end - 5);
  await seedGuestLine(page, { ...line, id: "last-frame" });
  await expect(status).toHaveAttribute("data-phase", "bite");
  await expect.poll(() => page.evaluate(() => window.__kordi?.lureShadow)).toBe("active");
  // Hold a separate write transaction until after the local deadline.
  const unlock = await page.evaluateHandle(() => new Promise<() => void>(resolve => {
    const open = indexedDB.open("kordi-neon-fishing-v1");
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("ledgers", "readwrite");
      const store = tx.objectStore("ledgers");
      let held = true;
      const keep = () => { if (held) store.get("guest").onsuccess = keep; };
      keep();
      resolve(() => { held = false; db.close(); });
    };
  }));
  try {
    await page.keyboard.press("r");
    await expect(status).toHaveAttribute("data-phase", "reeling");
    await page.clock.setFixedTime(line.end + 950);
    await expect.poll(() => page.evaluate(() => window.__kordi?.lureShadow)).toBe("pending");
    await expect(status).toHaveText("줄을 감고 있어요…");
  } finally {
    await unlock.evaluate(release => release());
    await unlock.dispose();
  }
  await expect(status).toHaveAttribute("data-phase", "caught");
  await expect(status).toContainText(/낚시 성공/);
  await expect.poll(() => page.evaluate(() => window.__kordi?.lureShadow)).toBe("hidden");
  await expect(page.locator("[data-fishing-catch]")).toBeVisible();
  const caught = await readGuestLedger(page);
  expect(caught.replacements).toEqual(missed.replacements);
  expect(caught.basket.clownfish).toBe(1);
});

test("creek hints keep the species hidden and distinguish a splash from quiet water", async ({ page }) => {
  const start = Date.UTC(2026, 11, 15, 3);
  await page.clock.setFixedTime(start);
  await openWorld(page, "hall");
  await teleport(page, { x: 49, y: .5, z: 0 });
  await page.getByRole("button", { name: "실로폰 다리에서 낚시" }).click();
  const dock = page.getByRole("dialog");
  await dock.getByRole("button", { name: "이곳의 어종" }).click();
  const clue = dock.locator("[data-fishing-clue]");
  await expect(clue).toContainText("곤충 미끼");
  await dock.getByRole("button", { name: "미발견 2번", exact: true }).press("Enter");
  await expect(clue).toContainText("가라앉는 먹이");
  await expect(dock).not.toContainText("붕어");
  await dock.getByRole("button", { name: "낚시로 돌아가기" }).click();
  const status = dock.getByRole("status");
  for (const frightened of [true, false]) {
    const notice = frightened ? 3260 : 8060;
    await page.clock.setFixedTime(start + notice - 1700);
    await seedGuestLine(page, {
      id: String(notice), site: "stream", target: { x: 49, z: 4.6 }, started: start,
      bite: start + notice, end: start + notice + 12000, dry: true,
      encounter: { version: 3, food: "basic", outcome: "searching", notice, arrival: notice, taps: [],
        frightened: frightened ? ["12:1"] : [] },
    });
    await expect(status).toContainText(frightened ? "물보라에 놀라" : "다리 건너편");
    await expect(status).toHaveAttribute("data-phase", "searching");
    await page.keyboard.press("r");
    await expect(status).toHaveAttribute("data-phase", "ready");
    expect((await readGuestLedger(page)).replacements).toEqual({});
  }
});

for (const [fish, name, price] of [["whaleShark", "고래상어", 180], ["mantaRay", "만타가오리", 120]] as const) {
  test(`a saved ${fish} is reeled into both hands and kept in the basket`, async ({ page }) => {
    const start = Date.now();
    await page.clock.setFixedTime(start);
    await openWorld(page, "hall");
    const pier = await openPier(page, false);
    // Resume a cast saved before both species became regular catches.
    await seedGuestLine(page, {
      id: fish, site: "front", fish, started: start,
      bite: start + 4000, end: start + 5800, target: { x: -2, z: 58 }, lure: { x: -3, z: 58 },
      encounter: { version: 2, fish, outcome: "observe", food: "plankton", notice: 300, arrival: 2800, taps: [] },
    });
    const reel = pier.getByRole("button", { name: "줄 감기", exact: true });
    await expect(reel).toBeEnabled();
    await page.clock.setFixedTime(start + 4000);
    await expect(pier.getByRole("status")).toHaveAttribute("data-phase", "bite");
    await reel.click();
    await expect(page.locator("[data-fishing-catch]")).toContainText(`${name} 낚시 성공`);
    await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.catchShownAt)).toBeDefined();
    await page.clock.setFixedTime(start + 5950);
    await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBe(fish);
    await expect.poll(() => page.evaluate(() => window.__kordi?.lureShadow)).toBe("hidden");
    await page.clock.setFixedTime(start + 9000);
    await expect(pier.getByText("어망 · 1마리")).toBeVisible();
    await pier.getByRole("button", { name: /이곳의 어종/ }).click();
    await pier.getByRole("button", { name }).click();
    await expect(pier.getByText(/마라의 매입가/)).toBeVisible();
    await expect(pier.getByRole("img", { name: `${price} 노트` })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pier).toBeHidden();
    await page.keyboard.press("KeyB");
    const guide = page.getByRole("dialog", { name: "도감" });
    await expect(guide.getByRole("img", { name: `${name} 입체 모형` })).toBeVisible();
    await expect(guide.getByText("누적 1마리")).toBeVisible();
    await expect(guide.getByRole("button", { name: /기증|모형 만들기/ })).toHaveCount(0);
  });
}

test("a quiet line survives a last-moment withdrawal and keeps the final score through a catch", async ({ page }) => {
  const start = Date.now();
  await page.clock.setFixedTime(start);
  await openWorld(page, "hall");
  const pier = await openPier(page, false);
  await expect(pier.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  const status = pier.getByRole("status");
  const line = { id: "last-cast", site: "front", started: start - 6000, target: { x: -2, z: 58 } } as const;
  await seedGuestLine(page, {
    ...line, dry: true, bite: start + 2060, end: start + 14060,
    encounter: { version: 3, food: "basic", outcome: "searching", notice: 8060, arrival: 8060, taps: [] },
  }, 0, { site: "front", count: 3, end: start, day: 0 });
  await expect(status).toContainText("더 기다리거나");
  await pier.getByRole("button", { name: "결과 보기" }).click();
  const score = pier.getByText("연습 챌린지 종료 · 3마리");
  await expect(score).toBeVisible();
  await expect(status).toHaveAttribute("data-phase", "searching");
  expect((await readGuestCast(page)).id).toBe(line.id);
  await seedGuestLine(page, {
    ...line, fish: "clownfish", bite: start + 300, end: start + 1500,
    encounter: { version: 3, food: "basic", outcome: "bite", notice: 6100, arrival: 6200, taps: [] },
  });
  await expect(status).toContainText("아직 감지 마세요");
  await page.clock.setFixedTime(start + 230);
  await page.keyboard.press("r");
  await expect(status).toHaveAttribute("data-phase", "waiting");
  await page.clock.setFixedTime(start + 300);
  await expect(status).toHaveAttribute("data-phase", "bite");
  await page.keyboard.press("r");
  await expect(status).toHaveAttribute("data-phase", "caught");
  await expect(score).toBeVisible();
  expect((await readGuestLedger(page)).basket.clownfish).toBe(1);
  await page.clock.setFixedTime(start + 400);
  await page.keyboard.press("r");
  await expect(pier.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  const startRound = pier.getByRole("button", { name: "3분 낚시 챌린지" });
  await expect(startRound).toBeEnabled();
  expect(await readGuestCast(page)).toBeNull();
  await startRound.click();
  await expect(score).toHaveCount(0);
  await expect(pier.getByText(/180초 · 0마리/)).toBeVisible();
});

test.describe("touch fishing", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

  for (const challenge of [true, false]) {
    test(`tools leave the bite visible and tappable ${challenge ? "during a challenge" : "outside a challenge"}`, async ({ page }) => {
      const start = Date.now();
      await page.clock.setFixedTime(start);
      await openWorld(page, "hall");
      await openPier(page, false);
      const controls = page.locator("[data-fishing-controls]");
      await expect(controls.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
      await seedGuestLine(page, {
        id: "tools-bite", site: "front", started: start - 4000, fish: "clownfish",
        target: { x: -2, z: 58 }, lure: { x: -1, z: 58 }, bite: start + 1000, end: start + 2000,
      }, 0, challenge ? { site: "front", count: 4, end: start + 46000, day: 0 } : null);
      await expect(controls.getByRole("status")).toHaveAttribute("data-phase", "waiting");
      const timer = controls.getByRole("timer");
      if (challenge) await expect(timer).toContainText("46초 · 4마리");
      else await expect(timer).toHaveCount(0);
      const tools = controls.getByRole("button", { name: "낚시 도구와 도감" });
      await tools.tap();
      await expect(tools).toHaveAttribute("aria-expanded", "true");
      await page.clock.setFixedTime(start + 1238);
      await expect(controls.getByText("입질이다! 지금 감으세요!")).toBeInViewport();
      const reel = controls.getByRole("button", { name: "줄 감기" });
      await expect(reel).toBeEnabled();
      await reel.tap();
      await expect(tools).toHaveAttribute("aria-expanded", "false");
      await expect(controls.getByRole("status")).toHaveAttribute("data-phase", "caught");
      expect((await readGuestLedger(page)).basket.clownfish).toBe(1);
      if (challenge) {
        await expect(timer).toContainText("45초 · 5마리");
        await page.clock.setFixedTime(start + 46000);
        await expect(timer).toContainText("0초 · 5마리");
        await tools.tap();
        await controls.getByRole("button", { name: "결과 보기" }).tap();
        await tools.tap();
        await expect(controls.getByText("연습 챌린지 종료 · 5마리")).toBeInViewport();
        await expect(timer).toHaveCount(0);
      }
    });
  }
});

test("a Blender hammerhead flexes as it comes out of the water and settles in both hands", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /TypeError|Shader Error/.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const start = Date.now();
  await page.clock.setFixedTime(start);
  await openWorld(page, "hall");
  const pier = await openPier(page, false);
  const model = page.waitForResponse(response => response.url().endsWith("/models/hammerhead.glb"));
  await seedGuestLine(page, {
    id: "blender-hammerhead", site: "front", fish: "hammerhead", started: start,
    bite: start + 5000, end: start + 6100, target: { x: -2, z: 58 },
  });
  await expect(pier.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  expect((await model).ok()).toBe(true);
  await page.clock.setFixedTime(start + 5000);
  await expect(pier.getByRole("status")).toHaveAttribute("data-phase", "bite");
  await page.keyboard.press("r");
  await expect(page.locator("[data-fishing-catch]")).toContainText("귀상어");
  await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.catchShownAt)).toBeDefined();
  const shownAt = await page.evaluate(() => window.__kordi!.fishingView!.catchShownAt!);
  const tailSweep = () => page.evaluate(() => window.__kordi?.fishingView?.tailSweep);
  // A heavy fish beats more slowly. Check both strokes before the hands take the load.
  await page.clock.setFixedTime(shownAt + 155);
  await expect.poll(tailSweep).toBeGreaterThan(0.6);
  await page.clock.setFixedTime(shownAt + 440);
  await expect.poll(tailSweep).toBeLessThan(-0.6);
  await page.clock.setFixedTime(shownAt + 1700);
  await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBe("hammerhead");
  await expect.poll(async () => Math.abs((await tailSweep()) ?? 1)).toBeLessThan(0.2);
  // Multiple presses during the hold must leave this specimen on screen,
  // then start a single new cast without reeling it back in.
  await page.keyboard.press("r");
  await page.keyboard.press("r");
  await expect(pier.getByRole("button", { name: "다음 투척 예약됨" })).toBeVisible();
  expect(await page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBe("hammerhead");
  await page.clock.setFixedTime(shownAt + 3500);
  await expect(pier.getByRole("button", { name: "줄 감기" })).toBeEnabled({ timeout: 8000 });
  expect(errors).toEqual([]);
});

test("Escape stows both a saved line and a pending cast before E reopens fishing", async ({ page }) => {
  await openWorld(page, "hall");
  await teleport(page, { x: 49, y: 0.5, z: 0 });
  await expect(page.getByRole("button", { name: "실로폰 다리에서 낚시" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "실로폰 다리 개울" });
  const cast = dialog.getByRole("button", { name: "낚싯줄 던지기" });
  await page.keyboard.press("e");
  await expect(cast).toBeEnabled();
  for (const waitForSave of [true, false]) {
    await page.keyboard.press("r");
    if (waitForSave) await expect.poll(() => readGuestCast(page)).toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.keyboard.press("e");
    await expect(cast).toBeEnabled();
    await expect.poll(() => landing(page)).toEqual({ x: 49, z: 4.6 });
    expect(await readGuestCast(page)).toBeNull();
  }
});

test("walking along the beach lets E face the water and R cast at the preview", async ({ page }) => {
  await openWorld(page, "hall");
  const prompt = page.getByRole("button", { name: "피아노 앞바다 낚시" });
  await teleport(page, { x: 32, y: 0, z: 47 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(47);
  await walkUntilMoved(page, "ArrowRight", 1);
  await expect(prompt).toBeVisible();
  await page.keyboard.press("e");
  const panel = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });
  await expect(panel).toBeVisible();
  await page.waitForFunction(() => {
    const view = window.__kordi?.fishingView;
    return view?.landing && view.landing.z > 49 && Math.cos(view.heading) > .99 && view.cameraZ < 47;
  });
  const point = await landing(page);
  await page.keyboard.press("r");
  await expect(panel.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  expect((await readGuestCast(page)).target).toEqual(point);
});

test("keyboard aim turns Kordi, the rod and the camera without sliding the cast point", async ({ page }) => {
  await openWorld(page, "hall");
  await teleport(page, { x: 49, y: 0.5, z: 0 });
  await expect(page.getByRole("button", { name: "실로폰 다리에서 낚시" })).toBeVisible();
  await page.keyboard.press("e");
  const dialog = page.getByRole("dialog", { name: "실로폰 다리 개울" });
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await waitForCreekCamera(page);
  const before = await where(page);
  const view = () => page.evaluate(() => window.__kordi?.fishingView);
  const initial = (await view())!;

  await expect.poll(() => landing(page)).toEqual({ x: 49, z: 4.6 });
  // Leave room behind Kordi in the over-the-shoulder view without moving the landing point.
  await expect.poll(async () => before.z - (await view())!.cameraZ).toBeGreaterThan(7.3);
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await view())?.target).toEqual(expect.objectContaining({ x: expect.any(Number) }));
  const first = (await view())!.target!;
  await expect.poll(() => landing(page)).toEqual(first);
  const reach = (p: { x: number; z: number }) => Math.hypot(p.x - before.x, p.z - before.z);
  const bearing = (p: { x: number; z: number }) => Math.atan2(p.x - before.x, p.z - before.z);
  expect(Math.abs(bearing(first))).toBeCloseTo(Math.PI / 180, 3);
  await expect.poll(async () => Math.abs((await view())!.heading - initial.heading)).toBeGreaterThan(0.009);
  await expect.poll(async () => Math.abs((await view())!.cameraX - initial.cameraX)).toBeGreaterThan(0.03);
  expect((await view())!.target).toEqual(first);

  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Math.abs(((await view())!.target?.x ?? first.x) - first.x)).toBeGreaterThan(0.03);
  const second = (await view())!.target!;
  await expect.poll(() => landing(page)).toEqual(second);
  expect(bearing(second) - bearing(first)).toBeCloseTo(bearing(first), 3);
  expect(reach(second)).toBeCloseTo(reach(first), 5);

  const pitch = (await view())!.pitch;
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await view())!.pitch - pitch).toBeGreaterThan(0.002);
  expect(await where(page)).toMatchObject({ x: before.x, z: before.z });

  const selected = (await view())!.target!;
  await expect.poll(() => landing(page)).toEqual(selected);
  expect(bearing(selected)).toBeCloseTo(bearing(second), 5);
  expect(reach(selected) - reach(second)).toBeCloseTo(0.08, 3);
  await page.keyboard.press("r");
  await expect(dialog.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  await expect.poll(() => landing(page)).toBeNull();
  const line = await readGuestCast(page);
  expect(line.site).toBe("stream");
  expect(line.target).toEqual(selected);
  await expect.poll(async () => Math.abs((await view())!.heading - bearing(selected))).toBeLessThan(0.03);

  // Retracting and an unattended expiry both return to the confirmed world point.
  await page.clock.setFixedTime(line.started! + 500);
  await page.keyboard.press("r");
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await expect.poll(() => landing(page)).toEqual(selected);
  await page.keyboard.press("r");
  await expect(dialog.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  const next = await readGuestCast(page);
  expect(next.target).toEqual(selected);
  expect(next.encounter?.outcome).toBe("searching");
  await page.clock.setFixedTime(next.end + 1);
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await expect.poll(() => landing(page)).toEqual(selected);
  await page.keyboard.press("r");
  await expect(dialog.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  const replacement = await readGuestCast(page);
  expect(replacement.id).not.toBe(next.id);
  expect(replacement.target).toEqual(selected);
});

test("holding an arrow steers across frames and releasing it stops the landing point", async ({ page }) => {
  await openWorld(page, "hall");
  await teleport(page, { x: 49, y: 0.5, z: 0 });
  await page.getByRole("button", { name: "실로폰 다리에서 낚시" }).click();
  await expect.poll(() => landing(page)).toEqual({ x: 49, z: 4.6 });

  // One keydown must keep moving the target without keyboard repeat events.
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => (window.__kordi?.fishingView?.landing?.z ?? 0) > 4.85);
  await page.keyboard.up("ArrowUp");
  const sampleFrames = () => page.evaluate(async () => {
    const samples = [];
    for (let i = 0; i < 6; i++) {
      await new Promise(requestAnimationFrame);
      samples.push(window.__kordi?.fishingView?.landing);
    }
    return samples;
  });
  const stopped = await sampleFrames();
  expect(stopped[0]?.z).toBeGreaterThan(4.85);
  for (const point of stopped) expect(point).toEqual(stopped[0]);

  await page.keyboard.down("ArrowDown");
  await page.waitForFunction((previous) => (window.__kordi?.fishingView?.landing?.z ?? Infinity) < previous - 0.16, stopped[0]!.z);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const blurred = await sampleFrames();
  for (const point of blurred) expect(point).toEqual(blurred[0]);
  await page.keyboard.up("ArrowDown");
});

test("guest aiming works with the guide button focused and ignores locally saved paid bait", async ({ page }) => {
  await page.setViewportSize({ width: 1320, height: 850 });
  await openWorld(page, "hall");
  await seedGuestLine(page, null, 1);
  await teleport(page, { x: HALL_FRONT_PIER.x, y: .067, z: 50.9 });
  await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
  const dock = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });
  await expect(dock.getByRole("checkbox")).toHaveCount(0);
  const guideButton = dock.getByRole("button", { name: "이곳의 어종" });
  await expect(dock.getByText("방향키 조준")).toBeVisible();
  await expect.poll(landing.bind(null, page)).not.toBeNull();
  const initial = (await landing(page))!;

  const origin = await where(page);
  const radius = Math.hypot(initial.x - origin.x, initial.z - origin.z);
  await guideButton.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => landing(page)).not.toEqual(initial);
  await expect(guideButton).toBeFocused();
  const target = (await landing(page))!;
  const displacement = Math.hypot(target.x - initial.x, target.z - initial.z);
  expect(displacement).toBeCloseTo(2 * radius * Math.sin(Math.PI / 360), 3);
  await page.keyboard.press("r");
  await expect(dock.getByRole("button", { name: "줄 감기" })).toBeEnabled();
  expect((await readGuestCast(page)).target).toEqual(target);
});

test("the splash preview rejects an offshore boulder but accepts the water beside it", async ({ page }) => {
  await page.setViewportSize({ width: 1320, height: 850 });
  await page.goto("/?region=hall&quality=low");
  await waitForRegion(page, "hall");
  await seedGuestLine(page, null);
  await teleport(page, { x: HALL_FRONT_PIER.x, y: .067, z: 50.9 });
  await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
  const dock = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });
  await expect(dock.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  await expect.poll(() => landing(page)).not.toBeNull();

  // Above the visible boulder generated by the coastal scatter seed 2098.
  const rock = await hoverFishingPoint(page, { x: -7.3663, y: .28, z: 55.6941 });
  await expect.poll(() => landing(page)).toBeNull();
  await page.mouse.click(rock.x, rock.y);
  await expect(dock.getByRole("status")).toContainText(/바위, 땅, 다리에는/);
  expect(await readGuestCast(page)).toBeNull();

  const water = await hoverFishingPoint(page, { x: -2.5, y: -.3, z: 55.3 });
  await expect.poll(() => landing(page)).not.toBeNull();
  await page.mouse.click(water.x, water.y);
  await expect(dock.getByRole("button", { name: "줄 감기" })).toBeEnabled();
});
