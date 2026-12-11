import { expect, test, type Locator, type Page } from "@playwright/test";

declare global {
  interface Window {
    testMidi: {
      requests: number;
      setConnected: (connected: boolean) => void;
      setSecondDevice: () => void;
      setPermissionDenied: () => void;
      holdRequest: () => void;
      releaseRequest: () => void;
      isListening: () => boolean;
      send: (messages: number[][]) => void;
    };
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const id = "test-keyboard";
    const access = Object.assign(new EventTarget(), {
      inputs: new Map<string, MIDIInput>(),
    });

    let permissionDenied = false;
    let pendingRequest: Promise<void> = Promise.resolve();
    let releaseRequest: () => void = () => {};

    window.testMidi = {
      requests: 0,
      setConnected(connected) {
        const previous = access.inputs.get(id);
        if (previous) {
          Object.defineProperty(previous, "state", { value: "disconnected", configurable: true });
        }
        access.inputs.clear();
        if (connected) {
          // A reopened driver can expose a new port object with the same ID.
          access.inputs.set(id, {
            id,
            name: "Test MIDI keyboard",
            manufacturer: "Test",
            state: "connected",
            onmidimessage: null,
          } as MIDIInput);
        }
        access.dispatchEvent(new Event("statechange"));
      },
      setSecondDevice() {
        access.inputs.set("second-keyboard", { id: "second-keyboard", name: "Second keyboard", state: "connected", onmidimessage: null } as MIDIInput);
        access.dispatchEvent(new Event("statechange"));
      },
      setPermissionDenied() { permissionDenied = true; },
      holdRequest() { pendingRequest = new Promise((resolve) => { releaseRequest = resolve; }); },
      releaseRequest() { releaseRequest(); },
      isListening: () => Boolean(access.inputs.get(id)?.onmidimessage),
      send(messages) {
        const input = access.inputs.get(id);
        for (const data of messages) {
          const event = Object.assign(new Event("midimessage"), { data: new Uint8Array(data) });
          input?.onmidimessage?.(event as MIDIMessageEvent);
        }
      },
    };

    window.testMidi.setConnected(true);
    Object.defineProperty(navigator, "requestMIDIAccess", { value: async () => {
      window.testMidi.requests++;
      await pendingRequest;
      if (permissionDenied) throw new DOMException("MIDI denied", "NotAllowedError");
      return access;
    } });
  });
});

async function sendMidi(page: Page, ...messages: number[][]) {
  await page.evaluate((data) => window.testMidi.send(data), messages);
}

test("piano releases held keys and sustain when MIDI disconnects and resumes on reconnect", async ({ page }) => {
  await page.goto("/ko/piano", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "소리 켜고 시작하기" }).click();
  await expect(page.getByText("Test MIDI keyboard", { exact: true })).toBeVisible();

  await expect.poll(() => page.evaluate(() => window.testMidi.isListening())).toBe(true);

  const middleC = page.locator('[data-midi="60"]');
  const heldE = page.locator('[data-midi="64"]');
  await sendMidi(page, [0x90, 60, 100], [0xb0, 64, 127], [0x80, 60, 0], [0x90, 64, 100]);
  await expect(middleC).toHaveAttribute("data-ringing", "true");
  await expect(heldE).toHaveAttribute("data-active", "true");

  await page.evaluate(() => window.testMidi.setConnected(false));
  await expect(page.getByRole("status").filter({ hasText: "MIDI 연결이 끊겼어요" })).toBeVisible();
  await expect(middleC).not.toHaveAttribute("data-ringing", "true");
  await expect(heldE).not.toHaveAttribute("data-active", "true");
  await expect(heldE).not.toHaveAttribute("data-ringing", "true");

  await page.evaluate(() => window.testMidi.setConnected(true));
  await expect(page.getByText("Test MIDI keyboard", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.testMidi.isListening())).toBe(true);
  await sendMidi(page, [0x90, 60, 100]);
  await expect(middleC).toHaveAttribute("data-active", "true");
  await sendMidi(page, [0x90, 60, 0]);
  await expect(middleC).not.toHaveAttribute("data-active", "true");
  await expect(middleC).not.toHaveAttribute("data-ringing", "true");
});

test("a pitch held on two inputs stays active until the last input releases it", async ({ page }) => {
  await page.goto("/ko/piano");
  await page.getByRole("button", { name: "소리 켜고 시작하기" }).click();
  await expect.poll(() => page.evaluate(() => window.testMidi.isListening())).toBe(true);
  const c = page.locator('[data-midi="48"]');
  await page.keyboard.down("a");
  await expect(c).toHaveAttribute("data-active", "true");
  await sendMidi(page, [0x90, 48, 110], [0xb0, 64, 127], [0x80, 48, 0], [0x90, 64, 100]);
  // Wait for the MIDI batch to render before inspecting the overlapping key.
  await expect(page.locator('[data-midi="64"]')).toHaveAttribute("data-active", "true");
  await expect(c).toHaveAttribute("data-active", "true", { timeout: 2000 });
  await expect(c).not.toHaveAttribute("data-ringing", "true");
  await page.keyboard.up("a");
  await expect(c).toHaveAttribute("data-ringing", "true");
  await sendMidi(page, [0xb0, 64, 0]);
  await expect(c).not.toHaveAttribute("data-ringing", "true");
  await expect(c).not.toHaveAttribute("data-active", "true");
});

test("MIDI notes answer the chord shown in practice", async ({ page }) => {
  await page.goto("/ko/chord-practice", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "바로 연습" }).click();
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page.getByText("Test MIDI keyboard", { exact: true })).toBeVisible();

  const hintedKeys = page.locator('[data-midi][data-hint="true"]');
  await expect(hintedKeys).toHaveCount(3);
  const notes = await hintedKeys.evaluateAll((keys) => keys.map((key) => Number(key.getAttribute("data-midi"))));
  await sendMidi(page, ...notes.map((note) => [0x90, note, 100]));
  await expect(page.getByText("정확도", { exact: true }).locator("..")).toContainText("100%");
});

test("review grades a settled chord and reuses its submission when the response is lost", async ({ page, context }) => {
  const chord = { id: 19, name: "C", chordKey: "C", chordType: "MAJOR", notes: "C,E,G", difficulty: "EASY" };
  await context.addCookies([{ name: "kordi_at", value: "review-fixture", domain: "localhost", path: "/" }]);
  await page.route("**/api/backend/review/deck?*", route => route.fulfill({ json: {
    dueCount: 1, cards: [{ chord, due: true, correctCount: 0, wrongCount: 1, box: 1 }],
  } }));
  const submissions: { id: string | null; body: unknown }[] = [];
  await page.route("**/api/backend/review/results*", route => {
    const request = route.request();
    submissions.push({ id: new URL(request.url()).searchParams.get("attemptId"), body: request.postDataJSON() });
    return submissions.length === 1 ? route.abort() : route.fulfill({ json: { recorded: 1, dueCount: 0 } });
  });
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.goto("/ko/chord-practice/review");
  await page.getByRole("button", { name: "복습 시작" }).click();
  await expect.poll(() => page.evaluate(() => window.testMidi.isListening())).toBe(true);
  await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
  await page.clock.runFor(650);
  const on = [60, 64, 67].map(note => [0x90, note, 100]);
  await sendMidi(page, ...on);
  await expect(page.locator('[data-midi="60"]')).toHaveAttribute("data-active", "true");
  await sendMidi(page, ...on.map(([, note]) => [0x80, note, 0]));
  await expect(page.locator('[data-midi="60"]')).not.toHaveAttribute("data-active", "true");
  await page.clock.runFor(200);
  await expect(page.getByRole("button", { name: "건너뛰기" })).toBeVisible({ timeout: 2000 });
  await page.clock.resume();
  await sendMidi(page, ...on);
  await page.getByRole("button", { name: "다시 저장" }).click({ timeout: 10000 });
  await expect(page.getByText("오늘 복습 끝!")).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), body: { results: [{ chordId: 19, correct: true }] } });
  expect(submissions[1]).toEqual(submissions[0]);
});

test("piano distinguishes idle, searching and blocked MIDI permissions", async ({ page }) => {
  await page.goto("/ko/piano", { waitUntil: "domcontentloaded" });
  const status = page.getByRole("status").filter({ hasText: "MIDI" });
  await expect(status).toHaveText("소리를 켜면 MIDI 장치를 찾아요");
  await page.evaluate(() => {
    window.testMidi.holdRequest();
    window.testMidi.setPermissionDenied();
  });
  await page.getByRole("button", { name: "소리 켜고 시작하기" }).click();
  await expect(status).toHaveText("MIDI 장치를 찾는 중…");
  await page.evaluate(() => window.testMidi.releaseRequest());
  await expect(status).toContainText("브라우저의 사이트 권한에서 허용");
});

test("piano MIDI device selection has visible keyboard focus and announces the selected device", async ({ page }) => {
  await page.goto("/ko/piano", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.testMidi.setSecondDevice());
  await page.getByRole("button", { name: "소리 켜고 시작하기" }).click();
  const selector = page.getByRole("button", { name: /^MIDI 장치/ });
  await expect(selector).toHaveText("Test MIDI keyboard");
  await page.mouse.click(1, 1);
  for (let i = 0; i < 30 && !(await selector.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(selector).toBeFocused();
  await expect(selector).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Test MIDI keyboard" })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "Second keyboard" }).click();
  await expect(selector).toHaveText("Second keyboard");
  await expect(page.getByRole("status").filter({ hasText: "MIDI 연결됨" })).toHaveText("MIDI 연결됨: Second keyboard");
});

test("changing the piano key keeps the label, MIDI message and keyboard in place", async ({ page }) => {
  await page.goto("/ko/piano");
  const trigger = page.getByRole("button", { name: /^조성 / });
  const label = page.getByText("조성", { exact: true });
  const status = page.getByRole("status").filter({ hasText: "MIDI" });
  await trigger.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const buttonId = await trigger.getAttribute("id");
  const control = page.locator(`[id="${buttonId}"]`);
  const idlePill = page.locator('[role="status"]').filter({ hasText: "소리를 켜면 MIDI 장치를 찾아요" });
  const middleC = page.locator('[data-midi="60"]');
  const layout = () => Promise.all([label, control, idlePill, middleC].map(el => el.boundingBox()));
  const menu = page.getByRole("menu", { name: "조성" });
  for (const width of [1440, 768, 360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await label.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    })).toBe(1);
    const button = (await trigger.boundingBox())!;
    const message = (await status.boundingBox())!;
    expect(button.x + button.width <= message.x || button.y + button.height <= message.y).toBe(true);
    const initial = await layout();
    for (const name of ["C# minor", "자동"]) {
      await trigger.click();
      await expect(menu).toBeVisible();
      expect(await layout()).toEqual(initial);
      await page.getByRole("menuitemradio", { name, exact: true }).click();
      await expect(menu).toBeHidden();
      await expect(trigger).toHaveText(name);
      expect(await layout()).toEqual(initial);
      const value = control.locator("span").first();
      expect(await value.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitemradio", { name: "자동", exact: true })).toBeFocused();
  expect((await menu.boundingBox())!.height).toBeLessThanOrEqual(240);
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitemradio", { name: "B minor", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText("B minor");
  await page.evaluate(() => window.testMidi.setPermissionDenied());
  await page.getByRole("button", { name: /소리 켜고 시작하기/ }).click();
  await expect(status).toContainText("사이트 권한");
  const button = (await trigger.boundingBox())!;
  const message = (await status.boundingBox())!;
  expect(message.y).toBeGreaterThanOrEqual(button.y + button.height);
  expect(message.x + message.width).toBeLessThanOrEqual(320);
});

test.describe("touch free play", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    test(`operate the toolbar while holding a note at ${viewport.width}×${viewport.height}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      await page.goto("/ko/piano");
      await page.getByRole("button", { name: "소리 켜고 시작하기" }).tap();
      const key = page.locator('[data-midi="55"]');
      const box = (await key.boundingBox())!;
      const held = { id: 1, x: box.x + box.width / 2, y: box.y + box.height * 0.85 };
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held] });
      await expect(key).toHaveAttribute("data-active", "true");

      async function secondFingerTap(button: Locator) {
        const rect = (await button.boundingBox())!;
        const tap = { id: 2, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held, tap] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [tap] });
      }

      const octave = page.getByRole("group", { name: "옥타브", exact: true });
      await secondFingerTap(octave.getByRole("button", { name: "옥타브 올리기" }));
      await expect(octave).toHaveText("옥타브 4");
      await secondFingerTap(octave.getByRole("button", { name: "옥타브 내리기" }));
      await expect(octave).toHaveText("옥타브 3");
      await secondFingerTap(page.getByRole("button", { name: "소리 끄기", exact: true }));
      const unmute = page.getByRole("button", { name: "소리 켜기", exact: true });
      await expect(unmute).toHaveAttribute("aria-pressed", "true");
      await secondFingerTap(unmute);
      const pedal = page.getByRole("button", { name: "서스테인", exact: true });
      await secondFingerTap(pedal);
      await expect(pedal).toHaveAttribute("aria-pressed", "true");
      await expect(key).toHaveAttribute("data-active", "true");
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(key).toHaveAttribute("data-ringing", "true");
      await pedal.tap();
      await expect(key).not.toHaveAttribute("data-ringing", "true");
    });
  }

  test("play and rotate without requesting MIDI, then connect explicitly", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/ko/piano");
    const key = page.locator('[data-midi="60"]');
    const keyboard = page.locator('[role="group"]').filter({ has: key });
    const menu = page.getByRole("button", { name: "메뉴", exact: true });
    await expect(keyboard).toBeInViewport({ ratio: 0.45 }); // 88 keys scroll sideways
    const bounds = (await key.boundingBox())!;
    expect(bounds.y).toBeGreaterThan(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(390);
    const region = page.getByRole("region", { name: "피아노", exact: true });
    expect((await region.boundingBox())!.width).toBe(844);
    await menu.tap();
    await expect(page.getByRole("dialog").getByRole("link", { name: "피아노 월드" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "소리 켜고 시작하기" }).tap();
    const pedal = page.getByRole("button", { name: "서스테인" });
    await pedal.tap();
    await key.tap({ position: { x: 12, y: bounds.height - 12 } });
    await expect(key).toHaveAttribute("data-ringing", "true");
    await pedal.tap();
    await expect(key).not.toHaveAttribute("data-ringing", "true");

    await page.setViewportSize({ width: 568, height: 320 });
    await expect(key).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(menu).toBeInViewport();
    const before = (await key.boundingBox())!.x;
    await page.getByRole("button", { name: "옥타브 올리기" }).tap();
    await expect.poll(async () => (await key.boundingBox())!.x).toBeLessThan(before - 200);
    await page.getByRole("slider", { name: "세기" }).fill("110");
    await expect(page.getByRole("slider", { name: "세기" })).toHaveValue("110");
    expect(await page.evaluate(() => window.testMidi.requests)).toBe(0);
    await page.getByRole("button", { name: "MIDI 연결" }).tap();
    await expect(page.getByText("Test MIDI keyboard", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.testMidi.requests)).toBe(1);
  });
});
