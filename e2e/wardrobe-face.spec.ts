import { expect, test } from "@playwright/test";
import { SALON_DOOR, SALON_ROOM } from "../src/widgets/piano-world/engine/neon-salon";
import { collectErrors, openWorld, teleport, waitForRegion, where } from "./world";

test("walk into the Neon Street salon, style at the mirror, and return outside", async ({ page }, info) => {
  const errors = collectErrors(page);
  page.on("console", message => {
    if (/Shader Error|VALIDATE_STATUS false/.test(message.text())) errors.push(message.text());
  });
  await openWorld(page, "neon");
  const inventory = page.getByRole("dialog", { name: "인벤토리" });
  await page.keyboard.press("KeyI");
  await expect(inventory).toBeVisible();
  await expect(inventory.getByRole("button", { name: /몸 색|얼굴/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await teleport(page, { x: SALON_DOOR.x, y: 0, z: SALON_DOOR.z + 2.5 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(SALON_DOOR.x);
  await info.attach("salon-front", { body: await page.screenshot(), contentType: "image/png" });
  await page.keyboard.down("ArrowUp");
  try { await waitForRegion(page, "salon"); } finally { await page.keyboard.up("ArrowUp"); }
  const prompt = page.getByRole("button", { name: /거울 보기/ });
  const mirror = page.getByRole("dialog", { name: "스타일링 거울" });
  await expect(prompt).toBeHidden();
  await page.keyboard.down("ArrowUp");
  try { await expect(prompt).toBeVisible(); } finally { await page.keyboard.up("ArrowUp"); }
  await info.attach("salon-room", { body: await page.screenshot(), contentType: "image/png" });
  await page.keyboard.press("KeyE");
  const mint = mirror.getByRole("button", { name: "민트" });
  const smile = mirror.getByRole("button", { name: "웃는 눈" });
  await mint.click();
  await page.keyboard.press("Escape");
  await expect(mirror).toBeHidden();
  await prompt.click();
  await expect(mint).toHaveAttribute("aria-pressed", "false");
  await mint.click();
  await smile.click();
  await info.attach("styling-mirror", { body: await page.screenshot(), contentType: "image/png" });
  await mirror.getByRole("button", { name: "외형 적용" }).click();
  await expect(mirror).toBeHidden();
  await teleport(page, { ...SALON_ROOM.exit, y: 0 });
  await waitForRegion(page, "neon");
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(SALON_DOOR.z + 1.9, 1);
  await openWorld(page, "salon");
  await teleport(page, { x: 0, y: 0, z: SALON_ROOM.mirror.z + 1 });
  await prompt.click();
  await expect(mint).toHaveAttribute("aria-pressed", "true");
  await expect(smile).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
