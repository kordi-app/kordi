import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    testMidi: {
      setConnected: (connected: boolean) => void;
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

    window.testMidi = {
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
    Object.defineProperty(navigator, "requestMIDIAccess", { value: async () => access });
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
  await expect(page.getByText("MIDI 장치 없음", { exact: true })).toBeVisible();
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

test("MIDI notes answer the chord shown in practice", async ({ page }) => {
  await page.goto("/ko/chord-practice", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page.getByText("Test MIDI keyboard", { exact: true })).toBeVisible();

  const hintedKeys = page.locator('[data-midi][data-hint="true"]');
  await expect(hintedKeys).toHaveCount(3);
  const notes = await hintedKeys.evaluateAll((keys) => keys.map((key) => Number(key.getAttribute("data-midi"))));
  await sendMidi(page, ...notes.map((note) => [0x90, note, 100]));
  await expect(page.getByText("정확도", { exact: true }).locator("..")).toContainText("100%");
});
