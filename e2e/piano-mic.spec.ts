import { test, expect } from "@playwright/test";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("free play listens only on request and follows recorded piano triads", async ({ page }) => {
  test.skip(!await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"')), "Piano recordings require AAC decoding");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => {
      const audio = new AudioContext();
      await audio.resume();
      const out = audio.createMediaStreamDestination();
      const samples = await Promise.all([["A3",57],["B3",59],["Ds4",63],["F4",65],["A4",69]].map(async ([name, midi]) => {
        const response = await fetch("/audio/piano/" + name + ".m4a");
        return { midi: Number(midi), buffer: await audio.decodeAudioData(await response.arrayBuffer()) };
      }));
      let voices: AudioBufferSourceNode[] = [];
      Object.assign(window, {
        micStream: out.stream,
        playNotes(notes: number[]) {
          voices.forEach(v => v.stop());
          voices = notes.map(note => {
            const sample = samples.reduce((a,b) => Math.abs(a.midi-note) < Math.abs(b.midi-note) ? a : b);
            const voice = audio.createBufferSource();
            voice.buffer = sample.buffer;
            voice.playbackRate.value = 2 ** ((note - sample.midi) / 12);
            voice.connect(out);
            voice.start();
            return voice;
          });
        },
      });
      return out.stream;
    }}});
  });
  await page.goto("/ko/piano");
  const start = page.getByRole("button", { name: "마이크", exact: true });
  await expect(start).toBeInViewport();
  expect(await page.evaluate(() => "micStream" in window)).toBe(false);
  await start.tap();
  const chord = page.locator(".free-piano-chord");
  await expect(chord).toContainText("세 음", {timeout: 7000});
  const play = (notes: number[]) => page.evaluate(keys =>
    (window as unknown as {playNotes(keys: number[]): void}).playNotes(keys), notes);
  await play([60]);
  await page.waitForTimeout(500);
  await expect(chord).toContainText("세 음", {timeout: 7000});
  for (const [label, keys] of [["C",[60,64,67]],["Am",[57,60,64]],["F",[53,57,60]],["G",[55,59,62]]] as const) {
    await play([...keys]);
    await expect(chord.locator("span").first()).toHaveText(label, {timeout: 2000});
  }
  await play([]);
  await expect(chord).toContainText("세 음", {timeout: 7000});
  await page.getByRole("button", { name: "마이크 끄기" }).tap();
  expect(await page.evaluate(() => (window as unknown as {micStream: MediaStream}).micStream.active)).toBe(false);
});

test("microphone denial leaves the keyboard available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => {
      throw new DOMException("Denied", "NotAllowedError");
    }}});
  });
  await page.goto("/ko/piano");
  await page.getByRole("button", { name: "마이크", exact: true }).tap();
  await expect(page.locator(".free-piano-chord")).toContainText("마이크 권한");
  await expect(page.getByRole("button", { name: "소리 켜고 시작하기" })).toBeEnabled();
});
