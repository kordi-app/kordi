import { expect, test, type Locator } from "@playwright/test";
import { jumpUntilUp, openWorld, seedGuest, waitForRegion, walkUntilMoved, where } from "./world";

test("the bag uses each earned crown and accessory's own artwork", async ({ page }) => {
  await seedGuest(page, { bests: { clouds: 1, night: 1, ruins: 1, lagoon: 1, clockwork: 1, symphony: 1 }, necklace: true });
  await openWorld(page, "neon");
  await page.keyboard.press("KeyI");
  const bag = page.getByRole("dialog", { name: "인벤토리" });
  for (const [name,id] of Object.entries({
    "황금 목걸이":"gold-necklace", "안경":"glasses", "베레모":"beret", "꽃":"flower",
    "불꽃 왕관":"flame-crown", "심해의 왕관":"tide-crown",
  })) {
    const button = bag.getByRole("button", { name: new RegExp("^" + name + " ·") });
    await expect(button).toBeVisible();
    const path = await button.evaluate(async (el) => {
      const span = el.querySelector("span[aria-hidden]")!;
      const image = new Image();
      image.src = getComputedStyle(span).backgroundImage.slice(5,-2);
      await image.decode();
      return new URL(image.src).pathname;
    });
    expect(path).toBe(`/world/wardrobe/icons/${id}.webp`);
  }
});

test("the inventory takes keyboard focus and releases movement when closed", async ({ page }) => {
  await openWorld(page, "neon");
  const dialog = page.getByRole("dialog");
  await page.keyboard.press("KeyI");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("tab", { name: "의상", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByRole("region", { name: "장착 슬롯" })).toHaveCount(0);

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
  await page.getByRole("button", { name: "월드 메뉴", exact: true }).click();
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("노트는 로그인 후 이용")).toBeVisible();
  await dialog.getByRole("tab", { name: "아이템", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /^아기 달고래/ })).toHaveCount(0);
  await dialog.getByRole("tab", { name: "펫", exact: true }).click();
  await expect(dialog.getByText("아직 함께할 동료가 없어요.")).toBeVisible();
  await expect(dialog.getByText("카덴스")).toHaveCount(0);
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(dialog).toBeHidden();
  await jumpUntilUp(page);
  await expect(dialog).toBeHidden();
});

test("tabbing to the inventory button keeps it keyboard-operable, then movement resumes play", async ({ page }) => {
  await openWorld(page, "neon");
  const trigger = page.getByRole("button", { name: "인벤토리", exact: true });
  const dialog = page.getByRole("dialog");
  const menu = page.getByRole("button", { name: "월드 메뉴", exact: true });
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await walkUntilMoved(page, "ArrowLeft");
  await jumpUntilUp(page);
  await expect(dialog).toBeHidden();
});

test("a guest can put an earned pet in the bag and equip it again after reloading", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kordi:v1:world.moon-whale", "true"));
  await openWorld(page, "neon");
  const dialog = page.getByRole("dialog", { name: "인벤토리" });
  const pets = dialog.getByRole("tab", { name: "펫", exact: true });
  const petPanel = dialog.getByRole("tabpanel", { name: "펫", exact: true });
  const whale = petPanel.getByRole("button", { name: /^아기 달고래/ });

  await page.keyboard.press("KeyI");
  await pets.click();
  await expect(petPanel.getByRole("listitem")).toHaveCount(1);
  await expect(whale).toHaveAttribute("aria-pressed", "true");
  await expect(whale.getByText("장착 중")).toBeVisible();
  await whale.click();
  await expect(whale).toHaveAttribute("aria-pressed", "false");
  await expect(whale.getByText("장착 중")).toHaveCount(0);
  await dialog.getByRole("tab", { name: "아이템", exact: true }).click();
  const supplies = dialog.getByRole("tabpanel", { name: "아이템", exact: true });
  await expect(supplies).toBeVisible();
  await expect(supplies.getByText("아기 달고래")).toHaveCount(0);
  await expect(petPanel).toHaveCount(0);
  await page.reload();
  await waitForRegion(page, "neon");

  await page.keyboard.press("KeyI");
  await pets.click();
  await expect(whale).toHaveAttribute("aria-pressed", "false");
  await whale.click();
  await expect(whale).toHaveAttribute("aria-pressed", "true");
  await expect(whale.getByText("장착 중")).toBeVisible();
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

async function expectFourRows(panel: Locator) {
  const rows = await panel.evaluate(el => {
    const slots = [...el.querySelectorAll("li:not(:has(select))")].map(slot => slot.getBoundingClientRect()).filter(r => r.height > 0);
    const tops = [...new Set(slots.map(r => r.top))];
    return {
      count: tops.length,
      scroll: el.scrollTop,
      fourthBottom: Math.max(...slots.filter(r => r.top === tops[3]).map(r => r.bottom)),
      panelBottom: el.getBoundingClientRect().bottom,
    };
  });
  expect(rows.count).toBeGreaterThanOrEqual(4);
  expect(rows.scroll).toBe(0);
  expect(rows.fourthBottom).toBeLessThanOrEqual(rows.panelBottom + 1);
}

for (const viewport of [{ width: 1160, height: 760 }, { width: 390, height: 844 }, { width: 320, height: 480 }, { width: 820, height: 420 }, { width: 667, height: 375 }]) {
  test(`inventory controls stay in place across categories at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openWorld(page, "neon");
    const dialog = page.getByRole("dialog", { name: "인벤토리" });
    await page.keyboard.press("KeyI");
    await expect(dialog).toHaveCSS("opacity", "1");
    const tabs = dialog.getByRole("tablist");
    const title = dialog.getByRole("heading", { name: "아이템 가방" });
    const anchors = [dialog, dialog.getByRole("button", { name: "닫기" }), title, tabs];
    const bounds = await boundsOf(anchors);
    expect(bounds[3][1]).toBeGreaterThanOrEqual(bounds[2][1] + bounds[2][3] - 1);
    const outfit = dialog.getByRole("button", { name: /^베레모 ·/ });
    await expect(outfit).toBeVisible();
    await expectFourRows(dialog.getByRole("tabpanel", { name: "의상" }));
    await dialog.getByRole("tab", { name: "아이템", exact: true }).click();
    await expect(dialog.getByRole("tabpanel", { name: "아이템" })).toBeVisible();
    await expectFourRows(dialog.getByRole("tabpanel", { name: "아이템" }));
    await expect(outfit).toHaveCount(0);
    await expect(dialog.getByText("카덴스")).toHaveCount(0);
    await expect(dialog.locator("[data-equipped]")).toHaveCount(0);
    expect(await boundsOf(anchors)).toEqual(bounds);
    await dialog.getByRole("tab", { name: "무기", exact: true }).click();
    const weapons = dialog.getByRole("tabpanel", { name: "무기" });
    await expect(weapons.getByRole("listitem")).toHaveCount(1);
    const sword = weapons.getByRole("listitem").filter({ hasText: "카덴스" });
    const badge = sword.getByText("장착 중");
    await expect(badge).toBeInViewport();
    const [tile, mark] = await boundsOf([sword, badge]);
    expect(mark[0]).toBeGreaterThanOrEqual(tile[0]);
    expect(mark[0] + mark[2]).toBeLessThanOrEqual(tile[0] + tile[2]);
    await expect(sword.locator("svg").first()).toBeVisible();
    await expectFourRows(weapons);
    expect(await boundsOf(anchors)).toEqual(bounds);
    await dialog.getByRole("tab", { name: "의상", exact: true }).click();
    await expect(dialog.getByRole("tabpanel", { name: "아이템" })).toHaveCount(0);
    expect(await boundsOf(anchors)).toEqual(bounds);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "네온 거리", exact: true })).toBeFocused();
  });
}


test("equipping from the bag updates the independent equipment window", async ({ page }) => {
  await openWorld(page, "neon");
  await page.keyboard.press("KeyI");
  const bag = page.getByRole("dialog", { name: "인벤토리" });
  await bag.getByRole("button", { name: "베레모 · 장착" }).click();
  await expect(bag.getByRole("button", { name: "베레모 · 해제" }).getByText("장착 중")).toBeVisible();
  await page.keyboard.press("Escape");
  const gearTrigger = page.getByRole("button", { name: "장비창", exact: true });
  const menu = page.getByRole("button", { name: "월드 메뉴", exact: true });
  await menu.click();
  await gearTrigger.focus();
  await page.keyboard.press("Enter");
  const gear = page.getByRole("dialog", { name: "장비창" });
  const slots = gear.getByRole("region", { name: "장착 슬롯" });
  await expect(slots.getByText("카덴스")).toBeInViewport();
  await expect(slots.getByText("공격 속도")).toBeInViewport();
  await expect(slots.getByText("보통", { exact: true })).toBeInViewport();
  await expect(slots.getByText("기본 낚싯대")).toBeVisible();
  await expect(gear.getByRole("tablist")).toHaveCount(0);
  const hat = slots.getByRole("button", { name: "모자 · 베레모 · 해제" });
  await expect(hat).toContainText("베레모");
  await hat.click();
  await expect(slots.getByRole("button", { name: "모자 · 빈 슬롯" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.keyboard.press("KeyI");
  await expect(bag.getByRole("button", { name: "베레모 · 장착" })).toHaveAttribute("aria-pressed", "false");
});

test("help explains keyboard controls and hands movement back to the player", async ({ page }) => {
  await openWorld(page, "clouds");
  const help = page.getByRole("button", { name: "도움말", exact: true });
  await page.getByRole("button", { name: "월드 메뉴", exact: true }).click();
  await help.click();
  const dialog = page.getByRole("dialog", { name: "도움말" });
  const keyboard = dialog.getByRole("tabpanel", { name: "키보드 · 마우스" });
  await expect(keyboard.getByText("Shift", { exact: true })).toBeVisible();
  await expect(keyboard.getByText("Space", { exact: true })).toBeVisible();
  await expect(keyboard.getByRole("listitem")).toHaveCount(8);
  await expect(keyboard.getByText("1로 HP를, 2로 FP를 회복해요.")).toBeVisible();
  await expect(keyboard.getByText(/숫자 5~8로/)).toBeVisible();
  await dialog.getByRole("tab", { name: "터치" }).click();
  await expect(dialog.getByRole("tabpanel", { name: "터치" })).toBeVisible();
  await page.keyboard.press("KeyH");
  await expect(dialog).toBeHidden();
  await jumpUntilUp(page);
});

test("world shortcuts switch windows, preserve discovery clues and return control", async ({ page }) => {
  await openWorld(page, "neon");
  const shortcuts = [["I", "인벤토리"], ["U", "장비창"], ["C", "능력치"], ["H", "도움말"], ["B", "도감"]];
  const world = page.getByRole("region", { name: "네온 거리", exact: true });
  const menu = page.getByRole("button", { name: "월드 메뉴", exact: true });
  const bar = page.locator("[data-inventory-shortcuts]");
  await expect(bar.getByRole("button")).toHaveCount(1);
  await menu.click();
  for (const [key, name] of shortcuts) {
    const button = bar.getByRole("button", { name, exact: true });
    await expect(button).toHaveAttribute("aria-keyshortcuts", key);
    await expect(button).toBeInViewport();
  }
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await jumpUntilUp(page);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(bar.getByRole("button", { name: "인벤토리" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.mouse.click(460, 255);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await page.keyboard.press("Shift+KeyU");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const [key, name] of shortcuts) {
    await page.keyboard.press("Key" + key);
    await expect(bar.locator("button[aria-expanded]")).toHaveAttribute("aria-expanded", "false");
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog.getByRole("button", { name: "닫기" })).toBeFocused();
  }
  const guide = page.getByRole("dialog", { name: "도감" });
  for (const spot of ["앞바다", "북쪽 바다", "개울", "호수"]) {
    await guide.getByRole("tab", { name: spot }).click();
    await expect(guide.getByRole("tabpanel", { name: spot }).locator("[data-fishing-clue]")).toBeVisible();
  }
  await page.keyboard.press("KeyB");
  await expect(world).toBeFocused();
  await expect(guide).toBeHidden();
  await page.keyboard.press("KeyU");
  await expect(page.getByRole("dialog", { name: "장비창" })).toBeVisible();
  await page.keyboard.press("KeyU");
  await expect(page.getByRole("dialog")).toBeHidden();
});
