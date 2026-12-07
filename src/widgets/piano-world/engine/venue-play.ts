/** Free-play spots in three rooms. None are colliders, timed tasks, or score gates. */
type GroundPoint = { x: number; z: number };
export const NEON_SEQUENCE = { x: -12, z: 10.65, step: 1.17, lane: 1.08, columns: 8, tracks: 3 } as const;
export const NEON_TRACK_COLORS = ["#ffac6d", "#69ffe5", "#f885fa"] as const;
const SEED = [0b00010001, 0b01000100, 0b10100010];
export const neonLoop = { masks: [...SEED], step: -1, active: false, contact: -1 };
export function resetNeonLoop(empty = false) {
  neonLoop.masks.splice(0, neonLoop.masks.length, ...(empty ? [0, 0, 0] : SEED));
}

export function neonCell(track: number, beat: number): GroundPoint {
  const b = NEON_SEQUENCE;
  return { x: b.x + (beat - (b.columns - 1) / 2) * b.step, z: b.z + (track - 1) * b.lane };
}

export function updateNeonLoop(pos: GroundPoint, grounded: boolean) {
  const b = NEON_SEQUENCE;
  neonLoop.active = Math.hypot(pos.x - b.x, pos.z - b.z) < (neonLoop.active ? 8.4 : 7.4);
  if (!neonLoop.active) neonLoop.step = -1;
  const beat = Math.round((pos.x - b.x) / b.step + (b.columns - 1) / 2);
  const track = Math.round((pos.z - b.z) / b.lane + 1);
  let id = -1;
  if (grounded && beat >= 0 && beat < b.columns && track >= 0 && track < b.tracks) {
    const tile = neonCell(track, beat);
    if (Math.abs(pos.x - tile.x) <= 0.49 && Math.abs(pos.z - tile.z) <= 0.44) id = track * b.columns + beat;
  }
  const previous = neonLoop.contact;
  neonLoop.contact = id;
  if (id < 0 || id === previous) return null;
  neonLoop.masks[track] ^= 1 << beat;
  return { track, beat, on: Boolean(neonLoop.masks[track] & (1 << beat)) };
}

export const MURAL_PADS = [-3.2, -1.6, 0, 1.6, 3.2].map((offset, i) => ({
  x: 11 + offset, z: 7.65, r: 0.56, note: [60, 63, 67, 70, 74][i],
  color: ["#f96dba", "#ffbf78", "#a995ff", "#56f4d7", "#71bbff"][i],
}));
export const muralPlay = { contact: -1, tiles: [0, 0, 0, 0, 0], hits: Array.from({ length: 5 }, () => -Infinity) };
export function clearMural() { muralPlay.tiles.fill(0); muralPlay.hits.fill(-Infinity); }
export function findSpot(at: GroundPoint, spots: readonly (GroundPoint & { r: number })[]): number {
  return spots.findIndex((spot) => (spot.x - at.x) ** 2 + (spot.z - at.z) ** 2 <= spot.r ** 2);
}
export function tapMural(at: GroundPoint, grounded: boolean, now: number) {
  const index = grounded ? findSpot(at, MURAL_PADS) : -1;
  const previous = muralPlay.contact;
  muralPlay.contact = index;
  if (index < 0 || index === previous) return -1;
  muralPlay.tiles[index] = (muralPlay.tiles[index] + 1) % 4;
  muralPlay.hits[index] = now;
  return index;
}
export function enterNeonPlay() {
  resetNeonLoop();
  neonLoop.contact = -1;
  neonLoop.active = false;
  neonLoop.step = -1;
  muralPlay.contact = -1;
  clearMural();
}

export const CATHEDRAL_BELLS = [
  { x: -9.2, z: -10.9, r: 1.05, note: 50, color: "#e5bb78" },
  { x: -4.2, z: -13.9, r: 1.05, note: 57, color: "#8bbcf0" },
  { x: 3.5, z: -12.1, r: 1.05, note: 62, color: "#d292e3" },
];
export const ECHO_ALCOVE = { x: 8.5, z: -16.2, r: 1.45 };
export const chapelPlay = {
  bells: CATHEDRAL_BELLS.map(() => -Infinity), echoAt: -Infinity,
  contact: -1, inside: false, lastNote: null as number | null, phrase: [] as number[],
};
export function resetChapelPlay() {
  chapelPlay.bells.fill(-Infinity);
  chapelPlay.echoAt = -Infinity;
  chapelPlay.contact = -1;
  chapelPlay.inside = false;
  chapelPlay.lastNote = null;
  chapelPlay.phrase.length = 0;
}
export function updateChapelPlay(at: GroundPoint, grounded: boolean, midi: number | null, now: number) {
  if (midi !== null && chapelPlay.lastNote !== midi) {
    chapelPlay.phrase.push(midi);
    if (chapelPlay.phrase.length > 6) chapelPlay.phrase.shift();
  }
  chapelPlay.lastNote = midi;
  const index = grounded ? findSpot(at, CATHEDRAL_BELLS) : -1;
  const bell = index !== chapelPlay.contact ? index : -1;
  chapelPlay.contact = index;
  if (bell >= 0) chapelPlay.bells[bell] = now;
  const inside = grounded && findSpot(at, [ECHO_ALCOVE]) >= 0;
  const echo = inside && !chapelPlay.inside;
  chapelPlay.inside = inside;
  if (echo) chapelPlay.echoAt = now;
  return { bell, echo, notes: echo ? [...chapelPlay.phrase] : undefined };
}

export const JAZZ_SPOTS = [
  { id: "bass", x: -9.9, z: 8.2, r: 1.08, color: "#b9dc9a" },
  { id: "drums", x: -5.8, z: 8.9, r: 1.08, color: "#f5ac78" },
  { id: "keys", x: -1.7, z: 8.2, r: 1.08, color: "#91c8e7" },
  { id: "room", x: 2.2, z: 11.25, r: 1.08, color: "#dcb0ec" },
] as const;
export type JazzMix = typeof JAZZ_SPOTS[number]["id"];
export const LOUNGE_REPLY = { x: 4.2, z: -8.5, r: 1.3 };
export const LOUNGE_RECORDS = [
  { x: -8.6, z: -8.8, r: 0.84, style: "swing", color: "#e7b676" },
  { x: -5.9, z: -9.3, r: 0.84, style: "bossa", color: "#a9dbad" },
  { x: -3.2, z: -8.8, r: 0.84, style: "ballad", color: "#a6a7dd" },
] as const;
export type JazzRecordStyle = typeof LOUNGE_RECORDS[number]["style"];
export const loungePlay = {
  contact: -1, mix: "room" as JazzMix, inside: false, replyAt: -Infinity,
  recordContact: -1, style: "swing" as JazzRecordStyle,
};
export function resetLoungePlay() {
  Object.assign(loungePlay, { contact: -1, mix: "room", inside: false, replyAt: -Infinity, recordContact: -1 });
}
export function updateLoungePlay(at: GroundPoint, grounded: boolean, now: number) {
  const index = grounded ? findSpot(at, JAZZ_SPOTS) : -1;
  const mix = index >= 0 && index !== loungePlay.contact ? JAZZ_SPOTS[index].id : null;
  loungePlay.contact = index;
  if (mix) loungePlay.mix = mix;
  const inside = grounded && findSpot(at, [LOUNGE_REPLY]) >= 0;
  const reply = inside && !loungePlay.inside;
  loungePlay.inside = inside;
  if (reply) loungePlay.replyAt = now;
  const recordIndex = grounded ? findSpot(at, LOUNGE_RECORDS) : -1;
  const record = recordIndex >= 0 && loungePlay.recordContact !== recordIndex ? LOUNGE_RECORDS[recordIndex] : null;
  loungePlay.recordContact = recordIndex;
  if (record) loungePlay.style = record.style;
  return { mix, reply, record };
}

/** Physical furniture stands behind the interaction circles, so there is room to step and turn. */
export const CHAPEL_SHELTERS = CATHEDRAL_BELLS.map(({ x, z }) => ({ x, z: z - 1.95, r: 0.71 }));
export const CHAPEL_RESONATOR = { x: ECHO_ALCOVE.x, z: ECHO_ALCOVE.z - 2.03, r: 0.93 };
export const JAZZ_TRIO = JAZZ_SPOTS.slice(0, 3).map(({ x, z }) => ({ x, z: z + 2.05, r: 0.71 }));
export const LOUNGE_CRATES = LOUNGE_RECORDS.map(({ x, z }) => ({ x, z: z - 1.42, r: 0.47 }));
export const LOUNGE_COUNTER = { x: LOUNGE_REPLY.x, z: LOUNGE_REPLY.z - 2.51 };
export const NEON_MURAL_WALL = { x: 11, z: 3.85 };

export const STREET_VIGNETTES = {
  neonNoodles: { color: "#fff0d1", notes: [67, 72, 74, 79] },
  neonRecords: { color: "#f2a6da", notes: [53, 60, 64, 67] },
  neonPier: { color: "#a7edd9", notes: [50, 57, 62] },
} as const;
export const streetTouches: Record<keyof typeof STREET_VIGNETTES, number> = {
  neonNoodles: -Infinity, neonRecords: -Infinity, neonPier: -Infinity,
};
export function touchStreetProp(id: keyof typeof STREET_VIGNETTES, time: number): number[] {
  streetTouches[id] = time;
  return [...STREET_VIGNETTES[id].notes];
}
