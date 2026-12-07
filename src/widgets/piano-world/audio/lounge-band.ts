import * as Tone from "tone";
import { loungePlay, type JazzMix } from "../engine/venue-play";
import { leaseTransport, type TransportLease } from "@/shared/lib/audio";
import { VOICINGS, blockChord, chordSymbol, compVoicing, createImproviser, harmonyAt, rootAndFifth, walkingBar, type Harmony, type Voicing } from "./standards";

/**
 * The lounge's jazz trio, all synthesized, round ii–V–I in every key — and a
 * vibraphone that plays your line in block chords, the moment you step.
 * The jukebox switches what the band plays: swing, bossa nova or a ballad.
 *
 * One band at a time; start() is idempotent and stop() frees everything. The
 * instruments are built once per start; switching style only swaps the
 * pattern and tempo, so the vibes keep ringing and the reverb isn't rebuilt.
 * The band borrows the shared clock through a transport lease.
 */
export type LoungeStyle = "swing" | "bossa" | "ballad";
export const LOUNGE_STYLES: readonly LoungeStyle[] = ["swing", "bossa", "ballad"];

/** A note in a bar: where (bar-relative transport time), how long, how hard. */
type Hit = [at: string, duration: string, velocity: number];
/** A bass note: where, which (from the bar's harmony), how long. */
type BassHit = [at: string, pick: (h: Harmony, next: Harmony) => number, duration: string];

interface StyleDef {
  bpm: number;
  swing: number;
  /** the cymbal (ride wash) */
  cymbal: Hit[];
  /** the hi-hat / shaker */
  hat: Hit[];
  /** a woody rim click (bossa's clave) */
  rim: Hit[];
  bass: BassHit[];
  comp: Hit[];
  /** how your steps are harmonised, how long they ring, and how hard (relative) */
  step: { voicing: Voicing; length: string; level: number };
}

const walk = (beat: number) => (h: Harmony, next: Harmony) => walkingBar(h, next)[beat];
const root = (h: Harmony) => rootAndFifth(h)[0];
const fifth = (h: Harmony) => rootAndFifth(h)[1];

const STYLES: Record<LoungeStyle, StyleDef> = {
  swing: {
    bpm: 112,
    swing: 0.55,
    // "ding, ding-a, ding, ding-a"
    cymbal: [["0:0", "16n", 0.6], ["0:1", "16n", 0.6], ["0:1:2", "32n", 0.35], ["0:2", "16n", 0.6], ["0:3", "16n", 0.6], ["0:3:2", "32n", 0.35]],
    hat: [["0:1", "32n", 1], ["0:3", "32n", 1]],
    rim: [],
    // walking: a note a beat, approaching the next chord
    bass: [0, 1, 2, 3].map((beat): BassHit => [`0:${beat}`, walk(beat), "8n"]),
    // the Charleston: on 1 and on the "and" of 2
    comp: [["0:0", "4n", 0.55], ["0:1:2", "8n", 0.45]],
    step: { voicing: VOICINGS.block, length: "8n", level: 1 },
  },
  bossa: {
    bpm: 132,
    swing: 0,
    cymbal: [],
    // shaker eighths, leaning on the off-beats
    hat: [0, 1, 2, 3].flatMap((beat): Hit[] => [[`0:${beat}`, "32n", 0.45], [`0:${beat}:2`, "32n", 0.8]]),
    rim: [["0:0", "32n", 0.8], ["0:1:2", "32n", 0.7], ["0:3", "32n", 0.7]],
    // root and fifth, each anticipated by an eighth
    bass: [["0:0", root, "4n."], ["0:1:2", fifth, "8n"], ["0:2", fifth, "4n."], ["0:3:2", root, "8n"]],
    comp: [["0:0", "8n", 0.45], ["0:1:2", "8n", 0.4], ["0:3", "8n", 0.4]],
    step: { voicing: VOICINGS.light, length: "8n", level: 0.85 },
  },
  ballad: {
    bpm: 68,
    swing: 0.6,
    cymbal: [["0:0", "8n", 0.35], ["0:2", "8n", 0.3]],
    hat: [["0:1", "32n", 0.6], ["0:3", "32n", 0.6]],
    rim: [],
    bass: [["0:0", root, "2n"], ["0:2", fifth, "2n"]],
    comp: [["0:0", "2n.", 0.42], ["0:3:2", "8n", 0.3]],
    step: { voicing: VOICINGS.lush, length: "2n", level: 0.8 },
  },
};

/** Levels, set so the band plus your line sits around the piano's loudness (K-weighted RMS). */
const LEVELS = { cymbal: -30, hat: -32, rim: -26, bass: -14, comp: -20, vibes: -14 };

interface Instruments {
  cymbal: Tone.NoiseSynth;
  hat: Tone.NoiseSynth;
  rim: Tone.MembraneSynth;
  bass: Tone.MonoSynth;
  comp: Tone.PolySynth;
}

interface Band {
  nodes: Tone.ToneAudioNode[];
  lease: TransportLease;
  instruments: Instruments;
  /** the current style's scheduled hits (swapped by the jukebox) */
  pattern: number[];
  vibes: Tone.PolySynth;
  improviser: ReturnType<typeof createImproviser>;
}

let band: Band | null = null;
let style: LoungeStyle = "swing";
let mix: JazzMix = "room";

function applyMix(instruments: Instruments) {
  const at = (part: JazzMix) => mix === "room" ? 0 : mix === part ? 3 : -9;
  instruments.bass.volume.rampTo(LEVELS.bass + at("bass"), 0.24);
  instruments.comp.volume.rampTo(LEVELS.comp + at("keys"), 0.24);
  instruments.cymbal.volume.rampTo(LEVELS.cymbal + at("drums"), 0.24);
  instruments.hat.volume.rampTo(LEVELS.hat + at("drums"), 0.24);
  instruments.rim.volume.rampTo(LEVELS.rim + at("drums"), 0.24);
}
export function setLoungeMix(next: JazzMix) {
  mix = next;
  if (band?.lease.active) applyMix(band.instruments);
}

const note = (midi: number) => Tone.Frequency(midi, "midi").toNote();
/** The bar (0-based) a transport time falls in. */
const barAt = (time: number) => {
  const transport = Tone.getTransport();
  return Math.floor(transport.getTicksAtTime(time) / (transport.PPQ * 4));
};

/** Start the band in the current style (once audio has been started by a gesture). */
export function startLoungeBand() {
  if (Tone.getContext().state !== "running") return;
  if (band?.lease.active) return;
  stopLoungeBand(); // a band that lost the clock: free its synths first
  const lease = leaseTransport();

  // cymbal: a shimmering wash of filtered noise with a long tail
  // (MetalSynth throws when retriggered on a repeating schedule, so noise it is)
  const cymbalTone = new Tone.Filter({ type: "bandpass", frequency: 8500, Q: 1.4 }).toDestination();
  const cymbal = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.55, sustain: 0 } }).connect(cymbalTone);
  cymbal.volume.value = LEVELS.cymbal;

  const hatTone = new Tone.Filter({ type: "highpass", frequency: 6000 }).toDestination();
  const hat = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.04, sustain: 0 } }).connect(hatTone);
  hat.volume.value = LEVELS.hat;

  // a dry, woody click
  const rim = new Tone.MembraneSynth({ pitchDecay: 0.008, octaves: 1.5, envelope: { attack: 0.001, decay: 0.06, sustain: 0 } }).toDestination();
  rim.volume.value = LEVELS.rim;

  // upright-ish bass: a plucked, rounded tone
  const bass = new Tone.MonoSynth({
    oscillator: { type: "triangle" },
    filter: { type: "lowpass", Q: 1 },
    filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.4, baseFrequency: 180, octaves: 2 },
    envelope: { attack: 0.005, decay: 0.35, sustain: 0.5, release: 0.15 },
  }).toDestination();
  bass.volume.value = LEVELS.bass;

  // Rhodes-style comping
  const comp = new Tone.PolySynth(Tone.FMSynth);
  comp.set({
    harmonicity: 3,
    modulationIndex: 1.4,
    oscillator: { type: "sine" },
    envelope: { attack: 0.005, decay: 0.8, sustain: 0.25, release: 0.6 },
    modulation: { type: "sine" },
    modulationEnvelope: { attack: 0.005, decay: 0.3, sustain: 0.1, release: 0.4 },
  });
  const compTrem = new Tone.Tremolo({ frequency: 4.5, depth: 0.25 }).toDestination().start();
  comp.connect(compTrem);
  comp.volume.value = LEVELS.comp;

  // vibraphone for your line: a bright bar with a gentle motor tremolo and a little room
  const vibes = new Tone.PolySynth(Tone.FMSynth);
  vibes.set({
    harmonicity: 4,
    modulationIndex: 1.6,
    oscillator: { type: "sine" },
    envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 1.2 },
    modulation: { type: "sine" },
    modulationEnvelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.3 },
  });
  const vibesRoom = new Tone.Reverb({ decay: 1.8, wet: 0.22 }).toDestination();
  const vibesTrem = new Tone.Tremolo({ frequency: 5.5, depth: 0.3 }).connect(vibesRoom).start();
  vibes.connect(vibesTrem);
  vibes.volume.value = LEVELS.vibes;

  const instruments: Instruments = { cymbal, hat, rim, bass, comp };
  band = {
    nodes: [cymbal, cymbalTone, hat, hatTone, rim, bass, comp, compTrem, vibes, vibesTrem, vibesRoom],
    lease,
    instruments,
    pattern: schedulePattern(lease, instruments, STYLES[style]),
    vibes,
    improviser: createImproviser(),
  };
  applyMix(instruments);
  lease.start();
}

/** Set the style's tempo and feel, and schedule its hits to repeat every bar. Returns their ids. */
function schedulePattern(lease: TransportLease, { cymbal, hat, rim, bass, comp }: Instruments, def: StyleDef) {
  lease.set({ bpm: def.bpm, swing: def.swing, swingSubdivision: "8n" });
  const every = (at: string, play: (time: number) => void) => lease.repeat(play, "1m", at);
  return [
    ...def.cymbal.map(([at, d, v]) => every(at, (t) => cymbal.triggerAttackRelease(d, t, v))),
    ...def.hat.map(([at, d, v]) => every(at, (t) => hat.triggerAttackRelease(d, t, v))),
    ...def.rim.map(([at, d, v]) => every(at, (t) => rim.triggerAttackRelease("G5", d, t, v))),
    ...def.bass.map(([at, pick, d]) =>
      every(at, (t) => {
        const bar = barAt(t);
        bass.triggerAttackRelease(note(pick(harmonyAt(bar), harmonyAt(bar + 1))), d, t, 0.85);
      }),
    ),
    ...def.comp.map(([at, d, v]) =>
      every(at, (t) => comp.triggerAttackRelease(compVoicing(harmonyAt(barAt(t))).map(note), d, t, v)),
    ),
  ];
}

/** Stop the band and free its synths. */
export function stopLoungeBand() {
  if (!band) return;
  band.lease.release();
  band.nodes.forEach((node) => node.dispose());
  band = null;
}

/** False once another player has taken the shared clock (the band is silent then). */
export const isLoungeBandPlaying = () => band?.lease.active ?? false;

/**
 * The jukebox: switch to the next style. A playing band swaps only its pattern
 * and tempo — same instruments, same room, the clock keeps running (so the
 * changes carry on where they were and a ringing phrase isn't cut off).
 */
export function setLoungeStyle(next: LoungeStyle): LoungeStyle {
  if (next === style) return style;
  style = next;
  loungePlay.style = style;
  if (band?.lease.active) {
    band.lease.clear(band.pattern);
    band.pattern = schedulePattern(band.lease, band.instruments, STYLES[style]);
  }
  return style;
}

export function nextLoungeStyle(): LoungeStyle {
  return setLoungeStyle(LOUNGE_STYLES[(LOUNGE_STYLES.indexOf(style) + 1) % LOUNGE_STYLES.length]);
}

/**
 * Your step: the improviser picks a short phrase for the chord the band is on,
 * each note harmonised as a four-voice block chord (melody on top, voices
 * moving by step from chord to chord), and the vibraphone plays it right
 * away — waiting for the beat felt like lag. Returns the phrase's last note
 * and the chord it was played over (what the note display shows here).
 */
export function playLoungeStep(velocity = 0.75): { midi: number; chord: string } | null {
  if (!band?.lease.active) return null;
  const transport = Tone.getTransport();
  const ticks = transport.ticks;
  const bar = Math.floor(ticks / (transport.PPQ * 4));
  const beat = Math.floor(ticks / transport.PPQ) % 4;
  // the I lasts two bars: count the beats to the real change
  const beatsLeft = (harmonyAt(bar + 1).degree === harmonyAt(bar).degree ? 8 : 4) - beat;
  const phrase = band.improviser.next(harmonyAt(bar), harmonyAt(bar + 1), beat, beatsLeft);
  const { vibes } = band;
  const harmony = harmonyAt(bar);
  const { voicing, length: ring, level } = STYLES[style].step;
  const time = Tone.immediate();
  const eighth = Tone.Time("8n").toSeconds();
  phrase.forEach((midi, i) => {
    const at = time + i * eighth;
    const v = velocity * level * (i ? 0.85 : 1);
    const [top, ...under] = blockChord(midi, harmony, voicing);
    // the melody a touch louder than the voices under it, the last chord left to ring
    const length = i === phrase.length - 1 ? ring : "8n";
    vibes.triggerAttackRelease(note(top), length, at, v);
    if (under.length) vibes.triggerAttackRelease(under.map(note), length, at, v * 0.6);
  });
  return { midi: phrase[phrase.length - 1], chord: chordSymbol(harmony) };
}
