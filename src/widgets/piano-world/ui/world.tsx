"use client";

import type { Session } from "./meadow/session";
import type { Fish } from "../lib/neon-fishing";
import type { FishCollection } from "../lib/world-harbor-view";

import { lazy, memo, Suspense, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BOUNDS, SPAWN } from "../engine/layout";
import { nearSpring, SPRING } from "../engine/summit-water";
import { SEA, STREAM_LEVEL } from "../engine/water";
import { createFootsteps, stepFootsteps } from "../engine/footsteps";
import { HALL_CAST_LENGTH, HALL_WALK_BOUNDS, nearXylophoneWater } from "../engine/hall-shore";
import { bodyLanguage, createPlayerSim, jumpAndFall, placePlayer, walk, type Drift, type WalkEnv } from "../engine/player";
import type { CourseDef } from "../engine/course";
import type { Terrain } from "../engine/terrain";
import { interactablesIn, type InteractableId } from "../engine/interactables";
import { decorColliders } from "../engine/decor";
import { WorldWeather } from "./island/world-weather";
import { seaSurfaceAt } from "./island/sea-surface";
import { weatherAt, worldDaylight, worldNow } from "../world-clock";
import { skyAt } from "../engine/day-night";
import { islandHits } from "../engine/island";
import { createAmbience, resetAmbience, stepAmbience, type AmbienceEvents } from "../audio/island-ambience";
import { aimSunLight, applySky, createSunAim } from "./sun-light";
import { SUN_ONLY, SunShadowBudget } from "./frame/scenery";
import { HallShaderWarmup } from "./island/hall-render";
import { countrysideFloor, followHall, createHallCamera } from "./island/hall-camera";
import { cargo } from "../engine/citadel";
import { createKeepCamera, defaultPitch, followKeep, keepZoom } from "./citadel/framing";
import { passageWeight } from "./island/harp-camera";
import { useWorldMotion } from "./hooks/use-world-motion";
import { quality } from "./quality";
import { SKY_DRIFT, SKY_OPEN_SECONDS, openSky, skyNow, tickSky } from "../engine/sky-island";
import { TERRAINS } from "../engine/terrains";
import { createForeground, Foreground, updateForeground } from "./foreground";
import { RegionScene } from "./region-scene";
import { ballSpawns } from "../engine/ball";
import { NoteBall } from "./note-ball";
import {
  HARD_LANDING,
  JUMP_BUFFER,
  JUMP_SPEED,
  SPRING_BOOST,
  groundAt,
  idleInput,
  lerpAngle,
  type Arrival,
  type CircleCollider,
  type InputState,
} from "../engine/physics";
import { PORTAL_RADIUS, isDrawn, isWalkThrough, type RegionDef } from "../engine/regions";
import { crownLabelLift, EmoteBubble } from "./emote-bubble";
import { debugSeam } from "../lib/debug-seam";
import { catchPose, rodLineActive, type KordiMotion, type FishingMotion } from "@/entities/character";
import { KordiModel } from "@/entities/character/three";
import { Portal as WorldPortal } from "./portal";
import { FishingShadows } from "./neon-fishing/shadows";
import type { FishingAim } from "./neon-fishing/aim";
import { supportsMouseOrbit, useWorldOrbit } from "./hooks/use-touch-camera";
import { useFishingAim } from "./neon-fishing/use-fishing-aim";
import { CastPreviewContext } from "./neon-fishing/cast-preview";
import { createFishingSight, FishingSightContext, updateFishingSight, visitorFocus } from "./neon-fishing/fishing-sight";
import { RemoteKordi } from "./remote-kordi";
import { StepEffects as WorldEffects, type StepEffectsApi } from "./step-effects";
import { TargetBeam } from "./target-beam";
import { ChordCardStand, DiscoBall, Jukebox, MusicBox, PianoCat, Teacher } from "./world-props";
import type { WorldDisplay, WorldEvents, WorldPresence } from "./world-types";
import type { FrameContext } from "./frame/context";
import { framesFor, type FrameInputs, type RegionFrame } from "./frame/region-frames";
import { KORDI_SCALE } from "./neon-fishing/fish-scale";
import { createBallsFrame, enterBalls, stepBallsFrame } from "./frame/balls-frame";

export type { WorldDisplay, WorldEvents, WorldPresence } from "./world-types";

/** The cat's footsteps are heard within this distance */
const CAT_EARSHOT = 9;
const PORTAL_HEIGHT_TOLERANCE = 1.2;
const EMOTE_BUBBLE_HEIGHT = 2.75;
const stationary = idleInput();
/** Shadows are drawn for this far around Kordi (half-width); the map size comes from the quality tier */
const SHADOW_EXTENT = 28;
/** how far back along the light the shadow camera sits (clears the tower top) */
const SHADOW_DISTANCE = 45;
// Keep tall off-screen towers inside the light volume as the camera climbs.
const KEEP_SHADOW_DISTANCE = 128;
/** How often the island's sky is recomputed (it changes slowly) */
const SKY_INTERVAL = 0.2;
/** The keyboard plaza: the melody game's card shows only while you're here */
const PLAZA_REACH = { x: 36, zMin: -10, zMax: 16 };

/** You hear the cat settle on its spot from this far */
const CAT_SIGNAL_EARSHOT = 22;
const Battle = lazy(() => import("./meadow/battle").then(({ Battle }) => ({ default: Battle })));
const Sword = lazy(() => import("./meadow/battle").then(({ Sword }) => ({ default: Sword })));

/** How often my pet echoes a key I step on, an octave up */
const PET_ECHO_CHANCE = 0.3;

const StepEffects = memo(WorldEffects);
const Portal = memo(WorldPortal);
const GROTTO_LIGHT = new THREE.Color("#a1e2ff");
const LAMP_LIGHT = new THREE.Color("#ffe4cc");
const RegionDecor = lazy(() => import("./region-decor").then(({ RegionDecor }) => ({ default: RegionDecor })));
const NeonWorldDressing = lazy(() => import("./neon-world-dressing").then(({ NeonWorldDressing }) => ({ default: NeonWorldDressing })));
const HookedFish = lazy(() => import("./neon-fishing/hooked-fish"));

interface WorldProps {
  caughtFish?: Fish | null;
  streamFishing?: boolean;
  orbitMode: "off" | "active" | "paused";
  fishingAim?: RefObject<FishingAim | null>;
  fishingReady?: boolean;
  fishing?: RefObject<FishingMotion>;
  fishCollection?: FishCollection;
  region: RegionDef;
  /** changes identity on every region entry; the player is placed here */
  arrival: Arrival;
  playerPos: THREE.Vector3;
  hunt?: Session;
  english?: boolean;
  sound?: boolean;
  input: RefObject<InputState>;
  /** true once per jump press (reads and clears it) */
  takeJump: () => boolean;
  presence: WorldPresence;
  display: WorldDisplay;
  events: WorldEvents;
}

/**
 * The simulation and scene graph: moves Kordi with physics, follows with the
 * camera, detects keys / portals / interactables underfoot, and renders the
 * region. All per-frame state lives in refs; React state only changes when
 * something visible does (the emote bubble, who's here).
 */
export const World = memo(function World({ region, arrival, hunt, english, sound, playerPos, input, takeJump, presence, display, events, fishing, fishCollection, caughtFish, fishingAim, fishingReady, streamFishing, orbitMode }: WorldProps) {
  const { remotes, others, sendPosition, takeBallNews, sendBall } = presence;
  const { emote, target, appearance, rewards, interaction, celebrate, awake, warpAwakening, skyFound, dreamFound, hasNecklace, cosmicCrown } =
    display;
  /** the cave's light right now, 0 (dark) … 1 (the crown's full starlight): shared with its renderer */
  const caveLight = useRef(0);
  /** each region's and feature's own state between frames (see ./frame) */
  const frames = useRef({ balls: createBallsFrame() });
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const orbit = useWorldOrbit(canvas, orbitMode === "active", region);
  const hemi = useRef<THREE.HemisphereLight>(null);

  const kordi = useRef<THREE.Group>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const bubble = useRef<THREE.Group>(null);
  const lantern = useRef<THREE.Group>(null);
  const maestro = appearance.hat === "maestro-crown" && !display.tailoring?.headwear;
  const flameCrown = appearance.hat === "flame-crown" && !display.tailoring?.headwear;
  const crownLight = useRef<THREE.PointLight>(null);
  const moonFill = useRef<THREE.PointLight>(null);
  const fx = useRef<StepEffectsApi>(null);
  const reducedMotion = useWorldMotion();
  const glance = useRef(0);
  const motion = useRef<KordiMotion>({ phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 });
  const sim = useRef(createPlayerSim(playerPos));
  const { update: updateAim, focus: aimFocus, landing: aimLanding, defaultCast } = useFishingAim(sim, fishingAim, streamFishing);
  const castPreview = useMemo(() => new THREE.Uniform(new THREE.Vector3()), []);
  const fishingSight = useMemo(createFishingSight, []);
  const sightTargets = useRef({ angler: new THREE.Vector3(), float: new THREE.Vector3() });
  const turn = useRef<number | null>(null);
  const contact = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);
  const feet = useRef<ReturnType<typeof createFootsteps> | null>(null);
  /** island ambience (pipes, harp, bell, warp stones, places) between frames */
  const ambience = useRef(createAmbience());
  const view = useRef({ skyAt: -Infinity, nearKeys: true, fixedFloor: undefined as number | undefined, onStairs: false, moving: false });
  /** where the sun light points (follows the sky on the island) */
  const sunAim = useRef(createSunAim());
  const weatherCenter = useMemo(() => new THREE.Vector3(), []);
  const hallCamera = useRef(createHallCamera());
  const keepCamera = useRef(createKeepCamera());
  const lookTarget = useRef(new THREE.Vector3(SPAWN.x, 0.6, SPAWN.z - 1.2));
  const scratch = useRef({ camera: new THREE.Vector3(), look: new THREE.Vector3() });

  /** Portals only fire after you've stepped clear of every portal once (no ping-pong on arrival) */
  const portalArmed = useRef(false);
  const placedFor = useRef<Arrival | null>(null);
  const seen = useRef({ celebrate, tuning: interaction.tuning, hearts: interaction.hearts, lantern: interaction.lantern });
  const remoteNotes = useRef(new Map<string, number | null>());
  /** keys held down by me and everyone in the channel: read every frame by the floor (no React renders) */
  const pressed = useRef<Set<number>>(new Set());

  const cat = useRef({ pos: new THREE.Vector3(SPAWN.x, 0, 1.2), key: null as number | null, heard: null as number | null });
  const nearby = useRef<InteractableId | null>(null);

  const cameraOffset = useMemo(() => new THREE.Vector3(...region.camera), [region]);
  const spawns = useMemo(() => ballSpawns(region.id, SPAWN), [region]);
  const items = useMemo(() => interactablesIn(region.id), [region]);
  const solids = useMemo<CircleCollider[]>(
    () => [
      ...items.filter((item) => item.solid > 0).map((item) => ({ x: item.x, z: item.z, radius: item.solid })),
      ...decorColliders(region.id),
    ],
    [items, region],
  );
  const course = region.course ?? null;
  const encore = region.id === "lagoon" || region.id === "clockwork" || region.id === "symphony";
  const contactUniforms = useMemo(() => ({
    strength: { value: 0 },
    ink: { value: encore ? new THREE.Color("#090c23") : new THREE.Color(.11, .055, .06) },
  }), [encore]);
  /** How strongly luminous gear and pets show here. The island follows the shared clock. */
  const nightGlow = useRef(0);
  const island = region.island === true;
  const hallShaders = useMemo(() => island ? new HallShaderWarmup() : null, [island]);
  const keep = region.id === "citadel";
  const countryside = region.id === "yeoul" || region.id === "meadow" ? region.id : null;
  const outdoors = island || keep || countryside !== null;
  const sunBudget = useMemo(() => outdoors ? new SunShadowBudget() : null, [outdoors]);
  const renderer = useThree((state) => state.gl);
  const planes = useMemo(createForeground, []);
  useLayoutEffect(() => {
    if (!island) return;
    const previous = renderer.localClippingEnabled;
    renderer.localClippingEnabled = true;
    return () => { renderer.localClippingEnabled = previous; };
  }, [island, renderer]);
  const shadowDistance = keep ? KEEP_SHADOW_DISTANCE : SHADOW_DISTANCE;
  /** solid ground beyond the keys (the island's, the dream sea's, the cave's) */
  const terrain = region.terrain ? TERRAINS[region.terrain] : null;
  /** this region's own per-frame rules (see ./frame/region-frames), set up fresh on coming into it */
  const regionFrames = useRef<{ region: RegionDef | null; frames: RegionFrame[] }>({ region: null, frames: [] });
  /**
   * The objects each frame fills in and hands around: made once and reused, so
   * the 60-a-second loop doesn't leave garbage behind for the collector.
   */
  const perFrame = useRef<{
    ctx: FrameContext;
    inputs: FrameInputs;
    walk: WalkEnv;
    jump: { pressed: boolean; held: boolean; buffer: number };
    fall: { course: CourseDef | null; island: Terrain | null; drift: Drift | null };
  } | null>(null);
  const ambienceEvents = useMemo<AmbienceEvents>(
    () => ({
      voice: events.onVoice,
      warpNearby: events.onWarpNearby,
      bell: () => {
        const p = sim.current.pos;
        fx.current?.confetti(p.x, p.y, p.z);
        const midnight = debugSeam?.night === true || !worldDaylight(worldNow());
        const opened = midnight && (!presence.online || debugSeam?.night === true) && openSky(skyNow(), SKY_OPEN_SECONDS, true);
        events.onBell(midnight, opened);
      },
    }),
    [events, presence.online],
  );

  function enterRegion(clock: THREE.Clock) {
    placedFor.current = arrival;
    feet.current = createFootsteps();
    const s = sim.current;
    const ground = groundAt(region, arrival.x, arrival.z, arrival.y ?? 0);
    placePlayer(s, arrival.x, ground.height, arrival.z);
    const surface = ground.solid === null ? undefined : terrain?.solids[ground.solid];
    view.current.fixedFloor = !course && ground.midi !== null ? 0 : surface?.cameraFloor;
    view.current.onStairs = false;
    resetAmbience(ambience.current, s.pos.x, ambienceEvents);
    if (island) {
      // a shimmer where you land (portal arrivals and warps alike)
      fx.current?.ripple(s.pos.x, s.pos.y, s.pos.z, "#7fd8ff");
      fx.current?.notes(s.pos.x, s.pos.y, s.pos.z, "#7fd8ff");
    }
    portalArmed.current = false;
    if (regionFrames.current.region !== region) {
      view.current.skyAt = -Infinity;
      regionFrames.current = { region, frames: framesFor(region, { caveLight }) };
    }
    for (const frame of regionFrames.current.frames) frame.enter?.(clock.getElapsedTime());
    keepCamera.current.ready = false;
    if (keep || countryside) orbit.current = { yaw: 0, pitch: defaultPitch };
    const cameraY = view.current.fixedFloor ?? s.pos.y;
    camera.position.set(s.pos.x, cameraY, s.pos.z).add(cameraOffset);
    lookTarget.current.set(s.pos.x, cameraY + 0.6, s.pos.z - 1.2);
    hallCamera.current.ready = false;
    enterBalls(frames.current.balls, region.id, spawns);
  }

  useFrame((state, rawDelta) => {
    // Never advance a physics step backward when the frame clock is re-based.
    if (!Number.isFinite(rawDelta) || rawDelta < 0) return;
    const dt = Math.min(rawDelta, 0.05);
    const s = sim.current;
    const knockedOut = !!hunt?.fight.down;
    const keys = knockedOut ? stationary : input.current;

    // Place the player before anything can use the previous region's platform.
    if (placedFor.current !== arrival) enterRegion(state.clock);

    // playtests (development only): jump straight to a spot
    if (debugSeam?.teleport) {
      const { x, y, z } = debugSeam.teleport;
      debugSeam.teleport = null;
      placePlayer(s, x, y, z);
      view.current.fixedFloor = undefined;
      view.current.onStairs = false;
      keepCamera.current.ready = hallCamera.current.ready = false;
      feet.current = createFootsteps();
    }

    // the sky's star steps come and go: settle what's solid before anything moves
    const skyClock = skyNow();
    if (island) tickSky(skyClock);

    const now = state.clock.getElapsedTime();
    hallShaders?.step(state.gl, scene, camera);
    perFrame.current ??= {
      ctx: { s, dt, now, region, events, fx: null, sendPositionNow: false, lift: null },
      inputs: {
        landing: null, midi: null,
        steering: false,
        sitting: false,
        skyClock: 0,
        cosmicCrown: false,
        hasNecklace: false,
        scene,
        hemi: null,
      },
      walk: { bounds: BOUNDS, course: null, island: null, props: [], players: [] },
      jump: { pressed: false, held: false, buffer: JUMP_BUFFER },
      fall: { course: null, island: null, drift: null },
    };
    const reused = perFrame.current;
    const ctx = reused.ctx;
    ctx.s = s;
    ctx.dt = dt;
    ctx.now = now;
    ctx.region = region;
    ctx.events = events;
    ctx.fx = fx.current;
    ctx.sendPositionNow = false;
    ctx.lift = presence.lift.current;
    ctx.ride = undefined;
    // anything that moves on its own goes first (a course's sliding and crumbling steps, its dragon)
    const { frames: steps } = regionFrames.current;
    for (const frame of steps) frame.before?.(ctx);

    // --- walking, then body language
    // what you walk among this frame (other players move, so it's refilled every frame)
    const walkEnv = reused.walk;
    walkEnv.bounds = island ? HALL_WALK_BOUNDS : (course?.bounds ?? region.bounds ?? BOUNDS);
    walkEnv.course = course;
    walkEnv.hallShore = island;
    walkEnv.island = terrain;
    walkEnv.props = solids;
    walkEnv.players = remotes.current.values();
    if (knockedOut || (orbitMode === "paused" && !fishingReady)) {
      s.vx = 0;
      s.vz = 0;
    }
    const viewYaw = orbitMode === "active" && (supportsMouseOrbit(region) || keys.stickX || keys.stickZ)
      ? Math.atan2(camera.position.x - lookTarget.current.x, camera.position.z - lookTarget.current.z)
      : 0;
    const { speed, steering, travelHeading, moving } = walk(s, keys, dt, walkEnv, motion.current, viewYaw);
    if (moving !== view.current.moving) {
      view.current.moving = moving;
      events.onMoving(moving);
    }
    const m = motion.current;
    bodyLanguage(s, m, dt, speed, travelHeading);

    // --- jumping, falling, landing
    const ground = groundAt(region, s.pos.x, s.pos.z, s.pos.y);
    const jump = reused.jump;
    // Drain a jump pressed while down so it cannot fire at the return gate.
    if (knockedOut) s.jumpBuffer = 0;
    jump.pressed = takeJump() && !knockedOut;
    jump.held = keys.jumpHeld;
    const fall = reused.fall;
    fall.course = course;
    fall.island = terrain;
    fall.drift = island ? SKY_DRIFT : null;
    const landing = jumpAndFall(s, m, dt, ground, jump, fall);
    const interrupted = steering || (emote === "sit" && s.airborne) || hunt?.fight.swing || knockedOut;
    m.emote = interrupted ? null : emote;
    if (emote && interrupted) events.onEmoteCancel();
    // Keys and rope rails share the floor below them. Remember it through
    // takeoff, flight and landing, including the spring keys in Neon.
    const surface = ground.solid === null ? undefined : terrain?.solids[ground.solid];
    if (!s.airborne || landing) view.current.fixedFloor = !course && ground.midi !== null ? 0 : surface?.cameraFloor;
    const stair = surface?.stair;
    if (!s.airborne || stair) view.current.onStairs = !!stair;
    const passage = island ? passageWeight(s.pos) : 0;
    if (contact.current) {
      const gap = Math.max(0, s.pos.y - ground.height);
      const pad = contact.current;
      pad.visible = gap < 2.2 && !s.drifting;
      if (stair) {
        const pitch = Math.atan2(stair.rise, stair.run);
        pad.rotation.set(-Math.PI / 2 - stair.dz * pitch, 0, stair.dx * pitch, "ZXY");
      } else if (pad.rotation.x !== -Math.PI / 2 || pad.rotation.z) {
        pad.rotation.set(-Math.PI / 2, 0, 0);
      }
      const clearance = stair ? stair.rise * .5 + .012 : keep || countryside ? .072 : .012 + .064 * passage;
      pad.position.set(s.pos.x, ground.height + clearance, s.pos.z);
      pad.material.uniforms.strength.value = (course || outdoors ? .59 : .38) * Math.max(0,1-gap/2.2);
    }
    if (landing && landing.impact > HARD_LANDING) fx.current?.dust(s.pos.x, s.pos.y, s.pos.z);
    if (landing && region.id === "clouds" && ground.midi !== null && !reducedMotion.matches) {
      fx.current?.ripple(s.pos.x, s.pos.y, s.pos.z, "#ffce79");
    }
    // the region's own rules once you've moved (the island's secrets, the cave, the dream…)
    const inputs = reused.inputs;
    inputs.landing = landing;
    inputs.midi = s.airborne ? null : ground.midi;
    inputs.steering = steering;
    inputs.sitting = m.emote === "sit";
    inputs.skyClock = skyClock;
    inputs.cosmicCrown = cosmicCrown;
    inputs.hasNecklace = hasNecklace;
    inputs.scene = scene;
    inputs.hemi = hemi.current;
    for (const frame of steps) frame.after?.(ctx, inputs);
    m.stretch = s.airborne ? THREE.MathUtils.clamp(s.vy / JUMP_SPEED, -0.4, 1) : 0;

    // --- what's underfoot: nothing is pressed while in the air
    const midi = inputs.midi;
    if (!s.airborne && ground.platform !== s.platform) {
      s.platform = ground.platform;
      events.onPlatform(ground.platform);
    }
    // island terrain you walk onto plays its own instrument (drums sound on landing, above)
    const solidUnder = s.airborne ? null : ground.solid;
    const contactChanged = solidUnder !== s.solid;
    if (terrain && contactChanged) {
      s.solid = solidUnder;
      const piece = solidUnder === null ? null : terrain.solids[solidUnder];
      if (piece?.sound && !piece.bounce) {
        events.onVoice(piece.sound.voice, piece.sound.midi, 0.75);
        if (piece.tag) islandHits.set(piece.tag, now);
        fx.current?.notes(s.pos.x, s.pos.y, s.pos.z, region.theme.accent);
      }
    }
    if (midi !== s.midi) {
      s.midi = midi;
      if (!course) events.onStep(midi);
      // my whale sings along now and then, an octave up
      if (!course && midi !== null && appearance.pet && Math.random() < PET_ECHO_CHANCE) events.onVoice("crystal", midi + 12, 0.3);
      if (midi !== null) {
        const accent = region.theme.accent;
        fx.current?.notes(s.pos.x, s.pos.y, s.pos.z, accent);
        if (region.feature === "echo") fx.current?.ripple(s.pos.x, s.pos.y, s.pos.z, accent);
        if (region.feature === "springs" && ground.black) {
          s.airborne = true;
          s.jumped = true;
          s.springing = true;
          s.vy = JUMP_SPEED * SPRING_BOOST;
        }
      }
    }
    if (!course && feet.current) {
      const view = camera.matrixWorld.elements;
      stepFootsteps(feet.current, now, region, s.pos, !s.airborne, ground, remotes.current, events.onFootstep, view[0], view[2]);
    }
    const tackle = island ? fishing?.current : undefined;
    const fishingTime = Date.now();
    const presentation = tackle && catchPose(tackle, fishingTime);
    const focus = tackle ? visitorFocus(tackle, fishingTime) : 0;
    const line = tackle?.target && rodLineActive(tackle, fishingTime) ? tackle.target : null;
    const preview = tackle && !steering && !s.airborne ? aimFocus.current : null;
    const atSpring = streamFishing && nearSpring(s.pos.x, s.pos.y, s.pos.z);
    const forward = island && !s.airborne && (streamFishing || s.pos.y < .2) ? defaultCast() : null;
    const castHeading = tackle && forward
      ? Math.atan2(forward.point.x - s.pos.x, forward.point.z - s.pos.z) : s.heading;
    const aimed = line ?? preview?.point;
    const bearing = aimed ? Math.atan2(aimed.x - s.pos.x, aimed.z - s.pos.z) : castHeading;
    if (tackle && !steering && !s.airborne) {
      const towardViewer = Math.atan2(camera.position.x - s.pos.x, camera.position.z - s.pos.z);
      const facing = presentation ? lerpAngle(bearing, towardViewer + .30 * presentation.load, presentation.framing) : bearing;
      turn.current = lerpAngle(turn.current ?? s.heading, facing, 1 - Math.exp(-dt * (presentation ? 9 : 12)));
    } else {
      turn.current = null;
    }
    const bodyHeading = turn.current ?? s.heading;
    sendPosition(
      s.pos.x, s.pos.y, s.pos.z, bodyHeading, midi, m.emote,
      ctx.sendPositionNow || (region.feature === "musicbox" && contactChanged),
      ctx.ride,
    );
    if (debugSeam) {
      debugSeam.region = region.id;
      debugSeam.pos = { x: s.pos.x, y: s.pos.y, z: s.pos.z };
      debugSeam.airborne = s.airborne;
    }

    // --- note balls, shared with the channel
    stepBallsFrame(ctx, frames.current.balls, solids, { takeBallNews, sendBall });

    // --- one-shot effects requested by the page
    if (seen.current.celebrate !== celebrate) {
      seen.current.celebrate = celebrate;
      fx.current?.confetti(s.pos.x, s.pos.y, s.pos.z);
    }
    if (seen.current.tuning !== interaction.tuning) {
      seen.current.tuning = interaction.tuning;
      fx.current?.notes(s.pos.x, s.pos.y + 0.4, s.pos.z, "#ffd46b");
    }
    if (seen.current.hearts !== interaction.hearts) {
      seen.current.hearts = interaction.hearts;
      fx.current?.hearts(cat.current.pos.x, cat.current.pos.y + 0.6, cat.current.pos.z);
    }
    if (seen.current.lantern !== interaction.lantern) {
      seen.current.lantern = interaction.lantern;
      const box = items.find((item) => item.id === "musicBox");
      if (box) fx.current?.lantern(box.x, 0, box.z);
    }

    // --- interactables in reach (the cat wanders, so its spot is live)
    let closest: InteractableId | null = null;
    let closestDistance = Infinity;
    let glanceTarget = 0;
    for (const item of items) {
      const at = item.id === "cat" ? cat.current.pos : item;
      const distance = Math.hypot(s.pos.x - at.x, s.pos.z - at.z);
      if (distance < item.radius && distance < closestDistance) {
        closest = item.id;
        closestDistance = distance;
        if (island && !steering && !s.airborne && !emote && !tackle && !reducedMotion.matches) {
          const angle = Math.atan2(at.x - s.pos.x, at.z - s.pos.z) - bodyHeading;
          // Look towards objects in front without changing travel or fishing aim.
          glanceTarget = Math.cos(angle) > -.2 ? Math.sin(angle) * .37 : 0;
        }
      }
    }
    if (!closest && island && !s.airborne && nearSpring(s.pos.x, s.pos.y, s.pos.z)) closest = "hallSpringFishing";
    if (!closest && island && !s.airborne && nearXylophoneWater(s.pos.x, s.pos.y, s.pos.z)) closest = "hallStreamFishing";
    if (!closest && forward && forward.site !== "stream") closest = forward.site === "front" ? "hallFrontFishing" : "hallFishing";
    if (closest !== nearby.current) {
      nearby.current = closest;
      events.onNearby(closest);
    }

    const catDistance = Math.hypot(s.pos.x - cat.current.pos.x, s.pos.z - cat.current.pos.z);
    const heard = region.id === "hall" && catDistance < CAT_EARSHOT ? cat.current.key : null;
    if (heard !== cat.current.heard) {
      cat.current.heard = heard;
      events.onCatStep(heard);
    }

    // --- the island's ambient instruments, warp stones and places
    if (island) stepAmbience(ambience.current, s.pos, now, ambienceEvents);

    const nearKeys = !island || (Math.abs(s.pos.x) < PLAZA_REACH.x && s.pos.z > PLAZA_REACH.zMin && s.pos.z < PLAZA_REACH.zMax);
    if (nearKeys !== view.current.nearKeys) {
      view.current.nearKeys = nearKeys;
      events.onNearKeys(nearKeys);
    }

    // --- portals
    const inside = region.portals.find(
      (portal) =>
        isWalkThrough(portal) &&
        Math.hypot(s.pos.x - portal.x, s.pos.z - portal.z) < PORTAL_RADIUS &&
        Math.abs(s.pos.y - (portal.y ?? 0)) < PORTAL_HEIGHT_TOLERANCE,
    );
    if (!inside) {
      portalArmed.current = true;
    } else if (portalArmed.current && !s.airborne) {
      portalArmed.current = false;
      events.onPortal(inside.to);
    }

    // --- keys held by me and everyone else in the channel
    const down = pressed.current;
    down.clear();
    if (midi !== null) down.add(midi);
    for (const remote of remotes.current.values()) {
      if (remote.m !== null) down.add(remote.m);
      if (remoteNotes.current.get(remote.id) !== remote.m) {
        remoteNotes.current.set(remote.id, remote.m);
        if (!course) events.onRemoteStep(remote.id, remote.m);
      }
    }
    for (const id of remoteNotes.current.keys()) {
      if (!remotes.current.has(id)) {
        remoteNotes.current.delete(id);
        events.onRemoteStep(id, null);
      }
    }

    // --- place things
    if (kordi.current) {
      kordi.current.position.copy(s.pos);
      glance.current = THREE.MathUtils.damp(glance.current, glanceTarget, glanceTarget ? 3 : 10, dt);
      kordi.current.rotation.y = hunt?.fight.swing?.yaw ?? (bodyHeading + glance.current);
    }
    lantern.current?.position.set(s.pos.x + 0.9, s.pos.y + 2.6, s.pos.z + 1.4);
    bubble.current?.position.set(s.pos.x, s.pos.y + EMOTE_BUBBLE_HEIGHT, s.pos.z);
    // The keyboard is 52 keys wide: the sun travels with Kordi so nearby shadows stay crisp.
    // On the island the sky (and the sun's angle) follows the wall clock, shared by everyone.
    if (outdoors && now - view.current.skyAt > SKY_INTERVAL) {
      view.current.skyAt = now;
      const instant = worldNow();
      const sky = skyAt(instant, keep ? "citadel" : "island");
      const weather = weatherAt(instant);
      if (weather === "rain" || weather === "fog") sky.sunIntensity *= .68;
      if (scene.fog instanceof THREE.Fog) {
        const [near, far] = island && quality.tier === "minimal" ? [26, 62] : region.theme.fog;
        scene.fog.near = island && weather === "fog" ? 10 : near;
        scene.fog.far = island && weather === "fog" ? 39 : far;
      }
      nightGlow.current = sky.night;
      applySky(scene, light.current, hemi.current, sky);
      sunAim.current.dir.set(...sky.lightDir);
    } else if (!outdoors) {
      sunAim.current.dir.set(0.55, 0.84, 0.36).normalize();
      nightGlow.current = region.theme.petGlow ?? (region.theme.dark ? 0.6 : 0);
    }
    if (crownLight.current) {
      crownLight.current.position.set(s.pos.x, s.pos.y + 2.88, s.pos.z + 0.36);
      // Only the wearer illuminates the scene. Remote crowns share the unlit flames.
      crownLight.current.intensity = flameCrown
        ? 1.18 + .55 * nightGlow.current + .065 * Math.sin(state.clock.elapsedTime * 6.5)
        : maestro ? .48 + nightGlow.current * (1.1 + .22 * Math.sin(state.clock.elapsedTime * 1.5))
        : 0.20 + 0.8 * nightGlow.current;
    }
    if (light.current) {
      light.current.shadow.autoUpdate = sunBudget?.update(now, s.pos) ?? true;
      aimSunLight(light.current, sunAim.current, s.pos, { extent: SHADOW_EXTENT, mapSize: quality.shadowMap, distance: shadowDistance });
    }

    const follow = 1 - Math.exp(-dt * 4);
    // Both the falls and the keep interpolate tread heights. Track the grade
    // through an uphill jump and onto the landing, but never chase a drop.
    const floorY = countryside
      ? countrysideFloor(countryside, s.pos, ground.height, ground.solid)
      : view.current.fixedFloor ?? s.restY;
    const uphill = s.jumped && view.current.onStairs;
    const cameraY = s.drifting ? s.pos.y : course ? floorY : !terrain ? 0
      : uphill ? Math.max(floorY, surface?.cameraFloor ?? ground.height) : floorY;
    const { camera: wantCamera, look } = scratch.current;
    const yaw = orbitMode === "off" ? 0 : orbit.current.yaw;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    // Soft reflected lamplight on the camera-facing side, fading out at sunrise.
    if (moonFill.current) {
      moonFill.current.position.set(s.pos.x + 1.45 * sin + .65 * cos, s.pos.y + 3.25, s.pos.z + 1.45 * cos - .65 * sin);
      moonFill.current.color.copy(LAMP_LIGHT).lerp(GROTTO_LIGHT, passage);
      moonFill.current.intensity = keep
        ? Math.max(12 * nightGlow.current, 8 * (1 - THREE.MathUtils.smoothstep(s.pos.y, 4, 12)))
        : THREE.MathUtils.lerp(10 * nightGlow.current, 9, passage);
    }
    wantCamera.set(s.pos.x + cameraOffset.z * sin + cameraOffset.x * cos, cameraY + cameraOffset.y,
      s.pos.z + cameraOffset.z * cos - cameraOffset.x * sin);
    look.set(s.pos.x - 1.2 * sin, cameraY + 0.6, s.pos.z - 1.2 * cos);
    const freshLevel = atSpring ? SPRING.level : STREAM_LEVEL;
    if (tackle) {
      const wave = !streamFishing && line ? seaSurfaceAt(line.x, line.z, state.clock.elapsedTime) : 0;
      const waterY = streamFishing ? freshLevel : SEA.level + wave;
      tackle.waterY = (waterY - s.pos.y) / KORDI_SCALE;
      if (line) {
        // Reproject the fixed splash point into the *turning* avatar, not its walking direction.
        const dx = line.x - s.pos.x;
        const dz = line.z - s.pos.z;
        tackle.distance = (dx * Math.sin(bodyHeading) + dz * Math.cos(bodyHeading)) / KORDI_SCALE;
        tackle.lateral = (dx * Math.cos(bodyHeading) - dz * Math.sin(bodyHeading)) / KORDI_SCALE;
      } else {
        tackle.distance = (forward?.distance ?? HALL_CAST_LENGTH) / KORDI_SCALE;
        tackle.lateral = 0;
      }

      const distance = aimed ? Math.hypot(aimed.x - s.pos.x, aimed.z - s.pos.z) : HALL_CAST_LENGTH;
      const pitch = preview && !line ? THREE.MathUtils.clamp((distance - HALL_CAST_LENGTH) * 0.08, -0.24, 0.25) : 0;
      tackle.aimPitch = THREE.MathUtils.damp(tackle.aimPitch ?? 0, pitch, 12, dt);

      // Keyboard aim is in world space, so the camera can orbit without dragging the target.
      // Mouse hover turns the rod but does not pan the scene away from the pointer.
      const framing = line ?? (preview?.source !== "pointer" ? preview?.point : null);
      if (framing || forward) {
        const yaw = framing ? bearing : castHeading;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const reach = framing ? distance : forward?.distance ?? HALL_CAST_LENGTH;
        const dx = framing ? framing.x - s.pos.x : fx * reach;
        const dz = framing ? framing.z - s.pos.z : fz * reach;
        const aspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1.4;
        const range = reach - HALL_CAST_LENGTH;
        const portrait = aspect < 1;
        const waterFocus = (portrait ? 0.58 : atSpring ? 0.62 : 0.43) + .16 * focus;
        const setback = (portrait ? 16.4 : 9.7) + THREE.MathUtils.clamp(range * 0.32, -0.85, 1.55) - 1.1 * focus;
        const near = framing ? THREE.MathUtils.clamp(-range * 0.31, 0, 1.05) : 0;
        const shoulder = framing || fishingReady ? (portrait ? 6.9 : atSpring ? 4.1 : streamFishing ? 3.65 : 4.45) + near : 1.4;
        look.set(
          s.pos.x + dx * waterFocus,
          s.pos.y + (portrait ? -0.32 : 0.72) - THREE.MathUtils.clamp(range * 0.075, -0.25, 0.27) - .4 * focus,
          s.pos.z + dz * waterFocus,
        );
        wantCamera.set(look.x - fx * setback + fz * shoulder, s.pos.y + (portrait ? 8.7 : atSpring ? 7.75 : streamFishing ? 5.1 : 6.25) + near * 0.55, look.z - fz * setback - fx * shoulder);
      }
      if (presentation && tackle.target) {
        // Stay on the bank and leave room for the whole character and the larger catches.
        const yaw = Math.atan2(tackle.target.x - s.pos.x, tackle.target.z - s.pos.z) - 0.15;
        const portrait = camera instanceof THREE.PerspectiveCamera && camera.aspect < 1;
        const halfWidth = presentation.clearance[0] * KORDI_SCALE;
        const fit = camera instanceof THREE.PerspectiveCamera
          ? halfWidth * 1.38 / (camera.aspect * Math.tan(camera.fov * Math.PI / 360)) + presentation.z * KORDI_SCALE : 0;
        const distance = Math.max(portrait ? 8.25 : 7.15, fit, 5.4 + halfWidth * 1.88);
        const weight = presentation.framing * (tackle.reduced ? 0.48 : 1);
        wantCamera.x = THREE.MathUtils.lerp(wantCamera.x, s.pos.x - Math.sin(yaw) * distance, weight);
        wantCamera.z = THREE.MathUtils.lerp(wantCamera.z, s.pos.z - Math.cos(yaw) * distance, weight);
        wantCamera.y = THREE.MathUtils.lerp(wantCamera.y, s.pos.y + 3.05 + presentation.load * 1.15, weight);
        look.x = THREE.MathUtils.lerp(look.x, s.pos.x, weight);
        look.z = THREE.MathUtils.lerp(look.z, s.pos.z, weight);
        look.y = THREE.MathUtils.lerp(look.y, s.pos.y + (portrait ? 0.62 : 1.08 - .26 * presentation.load), weight);
      }
    }
    let near = 0.1;
    if (keep) {
      followKeep(keepCamera.current, camera.position, lookTarget.current, s.pos, cameraY,
        yaw, cameraOffset, dt, orbit.current.pitch);
    } else if ((island || countryside || course) && !tackle) {
      near = followHall(hallCamera.current, camera.position, lookTarget.current, s.pos, cameraY, yaw, cameraOffset, dt,
        course ? "course" : countryside ?? "hall");
    } else {
      hallCamera.current.ready = false;
      camera.position.lerp(wantCamera, follow);
      lookTarget.current.lerp(look, follow);
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      const lens = keep ? keepZoom(camera.aspect) : 1;
      if (camera.zoom !== lens) {
        camera.zoom = lens;
        camera.updateProjectionMatrix();
      }
    }
    if (island) updateForeground(planes, camera.position, lookTarget.current, s.pos.y, near);
    camera.lookAt(lookTarget.current);
    // A drum launches the character well above the ground the camera still sees.
    weatherCenter.set(s.pos.x, lookTarget.current.y - .6, s.pos.z);
    updateAim.current?.();
    const landingPoint = fishingReady ? aimLanding.current : null;
    if (landingPoint) castPreview.value.set(landingPoint.x, landingPoint.z, streamFishing ? (freshLevel === SPRING.level ? 3 : 2) : 1);
    else castPreview.value.set(0, 0, 0);
    if (tackle) {
      const { angler, float } = sightTargets.current;
      const target = line ?? landingPoint ?? aimFocus.current?.point;
      angler.set(s.pos.x, s.pos.y + 0.95, s.pos.z);
      updateFishingSight(fishingSight, camera.position, angler, target
        ? float.set(target.x, streamFishing ? freshLevel : SEA.level, target.z)
        : null);
    } else {
      fishingSight.active = false;
    }
    if (debugSeam) {
      const flames = flameCrown ? kordi.current?.getObjectByName("crown-flames") : null;
      debugSeam.walkView = (outdoors || course || region.id === "neon") && !tackle && kordi.current ? {
        height: camera.position.y,
        targetY: lookTarget.current.y,
        yaw: Math.atan2(camera.position.x - lookTarget.current.x, camera.position.z - lookTarget.current.z),
        range: Math.hypot(camera.position.x - s.pos.x, camera.position.z - s.pos.z),
        pitch: Math.atan2(camera.position.y - lookTarget.current.y, Math.hypot(
          camera.position.x - lookTarget.current.x, camera.position.z - lookTarget.current.z,
        )),
        feet: kordi.current.position.distanceTo(s.pos),
        scale: kordi.current.scale.x,
      } : undefined;
      debugSeam.keepView = keep ? {
        yaw: keepCamera.current.yaw, pitch: keepCamera.current.pitch, distance: keepCamera.current.distance,
        zoom: camera.zoom, scale: kordi.current?.scale.x ?? 0,
        playerDistance: kordi.current?.position.distanceTo(camera.position) ?? 0,
      } : undefined;
      debugSeam.crownFire = flames instanceof THREE.InstancedMesh && flames.geometry.hasAttribute("color")
        ? { count: flames.count, x: flames.instanceMatrix.array[12], light: crownLight.current?.intensity ?? 0 } : undefined;
      const pose = presentation && caughtFish ? kordi.current?.getObjectByName("caught-fish-pose") : null;
      const held = pose?.visible && pose.scale.x > 0.99 && Math.abs(pose.rotation.z) < 0.06;
      const specimen = caughtFish ? pose?.getObjectByName(`caught-${caughtFish}`) : null;
      debugSeam.fishingView = tackle ? {
        target: line ?? aimFocus.current?.point ?? null,
        landing: landingPoint,
        heading: bodyHeading, pitch: tackle.aimPitch ?? 0,
        cameraX: camera.position.x, cameraZ: camera.position.z,
        catchShownAt: tackle.caught ? tackle.catchShownAt : undefined,
        tailSweep: specimen instanceof THREE.Mesh ? specimen.morphTargetInfluences?.[0] : undefined,
        heldFish: held && specimen ? (caughtFish ?? null) : null,
      } : undefined;
    }
  });

  return (
    <>
      {region.id === "hall" && <WorldWeather position={weatherCenter} />}
      {region.id === "hall" && <FishingShadows position={playerPos} stream={fishing ? streamFishing : undefined} fishing={fishing} collection={fishCollection} />}
      <directionalLight
        ref={light}
        position={[SPAWN.x + 6, 12, SPAWN.z + 6]}
        intensity={region.theme.sun}
        color={region.theme.sunColor}
        castShadow
        shadow-mapSize={[quality.shadowMap, quality.shadowMap]}
        shadow-camera-layers-mask={island ? 1 | SUN_ONLY : 1}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={1}
        shadow-camera-far={shadowDistance * 2.5}
        shadow-intensity={keep ? 0.68 : 1}
        shadow-bias={-0.0004 * SHADOW_DISTANCE / shadowDistance}
        shadow-normalBias={keep ? 0.025 : 0.04}
        shadow-radius={keep ? 2 : 3}
      />
      <hemisphereLight ref={hemi} args={[region.theme.sky, region.theme.ground, region.theme.ambient * 0.89]} />
      {outdoors && <pointLight ref={moonFill} color="#ffe4cc" distance={7} decay={2} intensity={0} />}

      <Foreground.Provider value={island ? planes : null}>
        <CastPreviewContext.Provider value={castPreview}>
          <FishingSightContext.Provider value={fishingSight}>
            <RegionScene
              region={region}
              player={playerPos}
              pressed={pressed}
              rewards={rewards}
              caveLight={caveLight}
              hasNecklace={hasNecklace}
              cosmicCrown={cosmicCrown}
              remotes={remotes}
              awake={awake}
              warpAwakening={warpAwakening}
              skyFound={skyFound}
              dreamFound={dreamFound}
              fishCollection={fishCollection}
            />
          </FishingSightContext.Provider>
        </CastPreviewContext.Provider>
      </Foreground.Provider>
      {region.id === "neon" || region.id === "cathedral" || region.id === "lounge" ? (
        <RegionDecor region={region.id} party={interaction.party} pressed={pressed} />
      ) : null}
      {region.id === "neon" ? <NeonWorldDressing /> : null}
      {items.map((item) => {
        switch (item.id) {
          case "cat":
            return (
              <PianoCat
                hallShadows={island && quality.shadows}
                key={item.id}
                petting={interaction.petting}
                walkedAt={interaction.catWalkedAt}
                onKey={(midi) => {
                  cat.current.key = midi;
                }}
                onPosition={(position) => {
                  cat.current.pos.copy(position);
                  if (debugSeam) debugSeam.cat = { x: position.x, z: position.z };
                }}
                onSignal={(position) => {
                  if (playerPos.distanceTo(position) < CAT_SIGNAL_EARSHOT) events.onCatSignal();
                }}
              />
            );
          case "chordCard":
            return <ChordCardStand key={item.id} item={item} />;
          case "teacher":
            return <Teacher key={item.id} item={item} />;
          case "musicBox":
            return <MusicBox key={item.id} item={item} playing={interaction.musicBoxPlaying} />;
          case "jukebox":
            return <Jukebox key={item.id} item={item} playing />;
          case "discoBall":
            return <DiscoBall key={item.id} item={item} party={interaction.party} />;
        }
      })}
      {region.portals
        .filter(isDrawn)
        .map((portal) => (
          <Portal key={`${portal.to}-${portal.x}`} portal={portal} glow={region.theme.dark} />
        ))}
      {target !== null ? <TargetBeam midi={target} color={region.theme.accent} /> : null}
      <StepEffects ref={fx} />
      {spawns.map((_, i) => (
        <NoteBall
          key={`${region.id}-${i}`}
          accent={region.theme.accent}
          ref={(el) => {
            frames.current.balls.meshes[i] = el;
          }}
        />
      ))}

      {/* scaled up so the character reads at a glance against the giant keys */}
      <mesh ref={contact} rotation-x={-Math.PI/2}>
        <planeGeometry args={[2.06,1.49]} />
        <shaderMaterial transparent depthWrite={false} uniforms={contactUniforms}
          vertexShader={`varying vec2 at;
            void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`}
          fragmentShader={`uniform float strength; uniform vec3 ink; varying vec2 at;
            void main() {
              float d = dot(at,at);
              float alpha = pow(max(0.,1.-d),2.);
              gl_FragColor = vec4(ink,alpha*strength);
              #include <colorspace_fragment>
            }`} />
      </mesh>
      {hunt && <Battle session={hunt} sim={sim} pet={!!appearance.pet} english={!!english} sound={!!sound} />}
      <KordiModel grip={hunt?.pose} weapon={hunt && <Sword />} catchModel={caughtFish && fishing && <Suspense fallback={null}><HookedFish key={caughtFish} fish={caughtFish} tackleRef={fishing} /></Suspense>} fishing={fishing} petFishingPerch={Boolean(fishing)} ref={kordi} motion={motion} scale={KORDI_SCALE} appearance={appearance} tailoring={display.tailoring} glow={nightGlow} />
      {(flameCrown || maestro || (cosmicCrown && region.feature !== "cave")) ? (
        <pointLight ref={crownLight} name="Worn crown light" color={flameCrown ? "#ff9b4b" : maestro ? "#82ffe2" : "#c8caff"} intensity={0.2} distance={flameCrown ? 4.5 : 3.2} decay={2} />
      ) : null}
      {course?.beams ? (
        // a small lantern Kordi carries through the dark
        <group ref={lantern}>
          <pointLight color="#ffd9a0" intensity={14} distance={7} decay={2} />
        </group>
      ) : null}
      <group ref={bubble}>{emote ? <EmoteBubble emote={emote} offsetY={crownLabelLift(appearance.hat, display.tailoring)} /> : null}</group>
      {region.id !== "meadow" && others.map((other) => (
        <RemoteKordi key={other.id} id={other.id} name={other.name} distanceLod={outdoors} remotes={remotes} course={course !== null} car={keep ? cargo.fallsLift : undefined} keys={region.keys} glow={nightGlow} />
      ))}
    </>
  );
});
