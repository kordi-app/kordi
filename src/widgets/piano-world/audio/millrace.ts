import * as Tone from "tone";
import { isAudioStarted } from "@/shared/lib/audio";
import { wheelCentre } from "../engine/citadel";
import { worldNow } from "../world-clock";
import { loadWorldSample } from "./world-sample";

function waterLoop(take: "stream" | "wheel", phase = 0) {
  const ctx = Tone.getContext();
  let buffer: AudioBuffer | undefined, source: AudioBufferSourceNode | undefined;
  void loadWorldSample(`millrace/${take}`).then(data => { buffer = data; });
  const gain = ctx.createGain();
  gain.gain.value = 0;
  Tone.connect(gain, Tone.getDestination());
  return {
    set(level: number) {
      // A late download cannot start a loop after leaving the region.
      if (!source && buffer && level > 0) {
        source = ctx.createBufferSource();
        source.loop = true;
        source.buffer = buffer;
        source.connect(gain);
        source.start(0, (worldNow() / 1000 + phase) % buffer.duration);
      }
      if (source) gain.gain.setTargetAtTime(level, ctx.currentTime, .18);
    },
    dispose() {
      source?.stop();
      source?.disconnect();
      gain.disconnect();
    },
  };
}

export function millrace(village?: { x: number; y: number; z: number }) {
  if (!isAudioStarted() || Tone.getContext().state !== "running") return null;
  const stream = waterLoop("stream");
  // One paddle per second. The 20-paddle village rotor starts at bottom
  // dead centre, while the 18-paddle keep rotor starts half a beat away.
  const wheel = waterLoop("wheel", village ? 0 : .5);
  function silence() {
    stream.set(0);
    wheel.set(0);
  }
  document.addEventListener("visibilitychange", silence);
  return {
    update(x: number, y: number, z: number) {
      if (document.hidden) return silence();
      const near = village
        ? Math.max(0, 1 - Math.hypot(x - village.x, y - village.y, z - village.z) / 11)
        : Math.max(0, 1 - Math.hypot(x - wheelCentre[0], y - wheelCentre[1], z - wheelCentre[2]) / 23);
      const well = Math.max(0, 1 - Math.hypot(x + 1, y - 12, z - 19) / 18);
      const gate = Math.max(0, 1 - Math.hypot(x + 8, y - 12, z - 31) / 10);
      const water = village ? near : Math.max(near, well * .68, gate * .39);
      stream.set(water * .133);
      wheel.set(near * near * .073);
    },
    dispose() {
      document.removeEventListener("visibilitychange", silence);
      stream.dispose();
      wheel.dispose();
    },
  };
}
