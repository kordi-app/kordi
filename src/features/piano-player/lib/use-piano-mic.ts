import { useEffect, useRef, useState } from "react";
import { pianoNotes } from "./piano-spectrum";

type State = "off" | "starting" | "listening" | "denied" | "unavailable";

export function usePianoMic() {
  const [state, setState] = useState<State>("off");
  const [notes, setNotes] = useState<number[]>([]);
  const session = useRef<AbortController | null>(null);

  function stop(next: State = "off") {
    session.current?.abort();
    session.current = null;
    setNotes([]);
    setState(next);
  }

  useEffect(() => () => session.current?.abort(), []);

  async function toggle() {
    if (session.current) return stop();
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) return stop("unavailable");
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setState("starting");
    try {
      // Resume within the tap gesture. Never route microphone audio to speakers.
      const context = new AudioContext();
      signal.addEventListener("abort", () => void context.close().catch(() => {}));
      window.addEventListener("pagehide", () => stop(), { signal });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stop();
      }, { signal });
      const resumed = context.resume().catch(() => {
        if (!signal.aborted) stop("unavailable");
      });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener("abort", release);
      stream.getAudioTracks().forEach(track =>
        track.addEventListener("ended", () => stop("unavailable"), { signal }));
      await resumed;
      if (signal.aborted) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = context.sampleRate > 64000 ? 16384 : 8192;
      analyser.smoothingTimeConstant = 0;
      const source = context.createMediaStreamSource(stream);
      source.connect(analyser);
      const bins = new Float32Array(analyser.frequencyBinCount);
      setState("listening");
      let last = "", displayed = "", count = 0;
      const timer = window.setInterval(() => {
        analyser.getFloatFrequencyData(bins);
        const frame = pianoNotes(bins, context.sampleRate / analyser.fftSize);
        const key = frame.join(",");
        count = key === last ? count + 1 : 1;
        last = key;
        if (key !== displayed && count >= (key ? 2 : 5)) {
          displayed = key;
          setNotes(frame);
        }
      }, 55);
      signal.addEventListener("abort", () => {
        clearInterval(timer);
        source.disconnect();
      });
    } catch (error) {
      if (!signal.aborted) stop(error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "unavailable");
    }
  }

  return { state, notes, toggle, active: state === "starting" || state === "listening" };
}
