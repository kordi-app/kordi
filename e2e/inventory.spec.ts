import { expect, test, type Locator } from "@playwright/test";
import { jumpUntilUp, openWorld, waitForRegion, walkUntilMoved, where } from "./world";

test("the inventory takes keyboard focus and releases movement when closed", async ({ page }) => {
  await openWorld(page, "neon");
  const dialog = page.getByRole("dialog");
  await page.keyboard.press("KeyI");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "기본 낚싯대" })).toBeInViewport();
  await expect(dialog.getByText("그랜드홀 해안이나 선착장에서 바다를 바라보면 사용할 수 있어요.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "모자", exact: true })).toHaveAttribute("aria-pressed", "true");

  const position = await where(page);
  await page.keyboard.down("ArrowLeft");
  try {
    // Keep the key down through several game frames while the inventory owns focus.
    await page.evaluate(() => new Promise<void>((resolve) => {
      let frames = 0;
      function tick() {
        if (++frames >= 5) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
  expect((await where(page)).x).toBeCloseTo(position.x, 3);
  await page.keyboard.press("KeyI");
  // A jump immediately after closing also works during the dialog's exit transition.
  await jumpUntilUp(page);
  await expect(dialog).toBeHidden();
  await walkUntilMoved(page, "ArrowRight");
});

test("the bag button opens and closes the inventory in portrait", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorld(page, "neon");
  const trigger = page.getByRole("button", { name: "인벤토리", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "펫", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /^아기 달고래/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(dialog).toBeHidden();
  await jumpUntilUp(page);
  await expect(dialog).toBeHidden();
});

test("tabbing to the inventory button keeps it keyboard-operable, then movement resumes play", async ({ page }) => {
  await openWorld(page, "neon");
  const trigger = page.getByRole("button", { name: "인벤토리", exact: true });
  const dialog = page.getByRole("dialog");
  await trigger.focus();
  await page.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await walkUntilMoved(page, "ArrowLeft");
  await jumpUntilUp(page);
  await expect(dialog).toBeHidden();
});

test("a guest can put an earned pet in the bag and equip it again after reloading", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kordi:v1:world.moon-whale", "true"));
  await openWorld(page, "neon");
  const dialog = page.getByRole("dialog", { name: "인벤토리" });
  const pets = dialog.getByRole("button", { name: "펫", exact: true });
  const whale = dialog.getByRole("button", { name: /^아기 달고래/ });

  await page.keyboard.press("KeyI");
  await pets.click();
  await expect(whale).toHaveAttribute("aria-pressed", "true");
  await whale.click();
  await expect(whale).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await waitForRegion(page, "neon");

  await page.keyboard.press("KeyI");
  await pets.click();
  await expect(whale).toHaveAttribute("aria-pressed", "false");
  await whale.click();
  await expect(whale).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

async function boundsOf(anchors: Locator[]) {
  return Promise.all(anchors.map(async (element) => {
    const box = await element.boundingBox();
    if (!box) throw new Error("Inventory control is missing");
    return [box.x, box.y, box.width, box.height].map(Math.round);
  }));
}

for (const viewport of [{ width: 1160, height: 760 }, { width: 390, height: 844 }, { width: 820, height: 420 }, { width: 667, height: 375 }]) {
  test(`inventory controls stay in place across categories at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openWorld(page, "neon");
    const dialog = page.getByRole("dialog", { name: "인벤토리" });
    await page.keyboard.press("KeyI");
    await expect(dialog.getByRole("group")).toBeVisible();
    // The opening transition scales the whole dialog before it reaches its layout size.
    await expect(dialog).toHaveCSS("opacity", "1");
    const frame = [dialog, dialog.getByRole("button", { name: "닫기", exact: true })];
    const controls = [...frame, dialog.getByRole("region", { name: "피팅룸" }), dialog.getByRole("heading", { name: "장착 슬롯" }), dialog.getByRole("group")];
    const anchors = await boundsOf(controls);
    await expect(dialog.locator("canvas")).toBeVisible();
    for (const name of ["몸 색", "펫", "모자"]) {
      await dialog.getByRole("button", { name, exact: true }).click();
      const shelf = dialog.getByRole("region", { name, exact: true });
      await expect(shelf).toBeVisible();
      if (name === "몸 색") {
        const last = shelf.getByRole("button").last();
        await last.focus();
        await expect(last).toBeInViewport();
        // Focusing the last item scrolls the shelf, keeping the controls outside it in place.
        expect(await shelf.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      }
      expect(await boundsOf(controls)).toEqual(anchors);
    }
    await dialog.getByRole("tab", { name: "어망", exact: true }).click();
    await expect(dialog.getByText("어망이 비었어요")).toBeVisible();
    expect(await boundsOf(frame)).toEqual(anchors.slice(0, frame.length));
    await dialog.getByRole("tab", { name: "장비", exact: true }).click();
    expect(await boundsOf(controls)).toEqual(anchors);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "네온 거리", exact: true })).toBeFocused();
  });
}
