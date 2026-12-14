import { FISH, type Fish } from "./fishing-catalog";
import { schoolHour, shadowCell } from "../fishing-water";

export type Specimen = { mm: number; grams: number; color: "gold" | "pearl" | "normal"; at: number };
export type FishRecord = { last: Specimen; longest: Specimen; heaviest: Specimen; rare?: Specimen | null };

/** Keep the original measurements for untouched cells and saved lines. */
export function specimen(fish: Fish, key: string | null | undefined, at: number, generation = 0): Specimen {
  const { cellX, cellZ } = shadowCell(key ?? "0:0");
  const identity = [fish, cellX, cellZ, schoolHour(cellX, cellZ, at)].join(":");
  let seed = 0;
  for (const ch of identity) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  seed ^= Math.imul(generation, 0x6a09e667);
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = (seed ^ (seed >>> 15)) >>> 0;
  const scale = .7 + (seed & 1023) / 1705;
  const build = .88 + ((seed >>> 10) & 255) / 1062.5;
  const roll = seed >>> 24;
  const base = FISH[fish];
  return { mm: Math.round(base.cm * 10 * scale), grams: Math.round(base.grams * scale * scale * scale * build),
    color: roll === 0 ? "gold" : roll <= 3 ? "pearl" : "normal", at };
}

export function updateRecord(previous: FishRecord | undefined, last: Specimen): FishRecord {
  return {
    last,
    longest: previous && previous.longest.mm >= last.mm ? previous.longest : last,
    heaviest: previous && previous.heaviest.grams >= last.grams ? previous.heaviest : last,
    rare: last.color !== "normal" ? last : previous?.rare,
  };
}
