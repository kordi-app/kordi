import { expect, test } from "@playwright/test";

const score = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
      <clef><sign>G</sign><line>2</line></clef></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
  </measure></part>
</score-partwise>`;

test("a different library entry with identical MusicXML gets its own playable sheet", async ({ page }) => {
  await page.route("**/scores/clair-de-lune.musicxml", route => route.fulfill({ body: score }));
  await page.goto("/ko/score");
  const play = page.getByRole("button", { name: "시작", exact: true });
  await expect(play).toBeEnabled();
  await page.locator('input[type="file"]').setInputFiles({
    name: "My copy.musicxml", mimeType: "application/xml", buffer: Buffer.from(score),
  });
  await expect(page.getByRole("button", { name: "My copy" })).toBeVisible();
  await expect(play).toBeEnabled();

  await page.route("**/scores/clair-de-lune.musicxml", route => route.abort());
  await page.getByRole("button", { name: "My copy" }).click();
  await page.getByRole("menuitemradio", { name: /Clair de lune/ }).click();
  await expect(page.getByText("악보를 불러오지 못했어요")).toBeVisible();
  await expect(play).toBeDisabled();
});

test("reset cancels a start that is waiting for piano samples", async ({ page }) => {
  await page.route("**/scores/clair-de-lune.musicxml", route => route.fulfill({ body: score }));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/audio/piano/**", async route => {
    await gate;
    await route.continue();
  });
  await page.goto("/ko/score");
  const play = page.getByRole("button", { name: "시작", exact: true });
  await play.click();
  try {
    await expect(play).toBeDisabled();
    await page.getByRole("button", { name: "처음으로" }).click();
  } finally {
    release();
  }
  await expect(page.getByText("피아노 소리 준비 중...")).toHaveCount(0);
  // The practice engine publishes its first running view on the next animation frame.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await expect(play).toBeEnabled();
  await play.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/기다리는 중/)).toBeVisible();
});

test("a slow import stays in the library without replacing a newer selection", async ({ page }) => {
  await page.route("**/scores/clair-de-lune.musicxml", route => route.fulfill({ body: score }));
  await page.goto("/ko/score");
  await expect(page.getByRole("button", { name: "시작", exact: true })).toBeEnabled();
  await page.evaluate(() => {
    const text = File.prototype.text;
    File.prototype.text = async function () {
      if (this.name === "First.xml") {
        await new Promise<void>(resolve => window.addEventListener("finish-import", () => resolve(), { once: true }));
      }
      return text.call(this);
    };
  });

  const fileInput = page.locator('input[type="file"]');
  for (const name of ["First.xml", "Second.xml"]) {
    await fileInput.setInputFiles({ name, mimeType: "application/xml", buffer: Buffer.from(score) });
  }
  const selected = page.getByRole("button", { name: "Second", exact: true });
  await expect(selected).toBeVisible();
  await selected.click();
  await page.evaluate(() => window.dispatchEvent(new Event("finish-import")));
  await expect(page.getByRole("menuitemradio", { name: "First" })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: "Second" })).toBeChecked();
});
