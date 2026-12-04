import { expect, test, type Page } from "@playwright/test";
import { HALL_FRONT_PIER, HALL_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { openWorld, teleport, walkUntilMoved } from "./world";

async function openPier(page: Page, north: boolean) {
  const pier = north ? HALL_PIER : HALL_FRONT_PIER;
  await teleport(page, { x: pier.x, y: 0.067, z: pier.z });
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(pier.z);
  await walkUntilMoved(page, north ? "ArrowUp" : "ArrowDown", 0.7);
  await page.getByRole("button", { name: north ? /그랜드홀 바다낚시/ : /피아노 앞바다 낚시/ }).click();
  return page.getByRole("dialog");
}

test("two guest tabs share one line across shores and only the successful reel earns a catch", async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  await Promise.all([openWorld(page, "hall"), openWorld(second, "hall")]);
  const [north, front] = await Promise.all([openPier(page, true), openPier(second, false)]);
  const cast = { name: "낚싯줄 던지기" };
  const reel = { name: "줄 감기" };
  const start = Date.now();
  async function clock(time: number) {
    await Promise.all([page.clock.setFixedTime(time), second.clock.setFixedTime(time)]);
  }
  await clock(start);
  await north.getByRole("button", cast).click();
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
  await clock(start + 6000);
  await expect(front.getByText(/이전 낚시는 끝났어요/)).toBeVisible();
  await expect(front.getByRole("button", cast)).toBeEnabled();
  await front.getByRole("button", cast).click();
  await expect(north.getByText(/피아노 앞바다 낚시터에 줄을/)).toBeVisible();

  await north.getByRole("button", { name: "닫기" }).click();
  const otherFront = await openPier(page, false);
  await expect(otherFront.getByRole("button", reel)).toBeEnabled();

  // Read the committed random bite time so a slow rendering machine can exercise the actual reel window.
  const bite = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open("kordi-neon-fishing-v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction("ledgers");
          const read = transaction.objectStore("ledgers").get("guest");
          read.onsuccess = () => resolve(read.result.cast.bite);
          read.onerror = () => reject(read.error);
          transaction.oncomplete = () => db.close();
        };
      }),
  );
  await clock(bite);
  await Promise.all(
    [otherFront, front].map((dialog) => expect(dialog.getByText("입질이다! 지금 감으세요!")).toBeVisible()),
  );
  // Each tab can submit the same cast ID before the other tab's notification arrives.
  await Promise.all(
    [page, second].map((tab) =>
      tab.evaluate(() => {
        const buttons = document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button');
        Array.from(buttons)
          .find((button) => button.textContent === "줄 감기")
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
