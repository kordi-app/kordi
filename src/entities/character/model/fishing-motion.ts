/** Times use the fishing ledger's wall clock. The presentation never changes the bite window. */
export interface RodAction {
  lineId?: string;
  pendingReelAt?: number;
  /** Local animation clock, independent of the server's search and bite deadlines. */
  tossAt?: number;
  reelInputAt?: number;
  castAt: number;
  biteAt: number;
  endAt: number;
  encounter?: { outcome: "searching" | "empty" | "bite" | "stolen" | "observe"; food: string; school?: number | null; notice: number; arrival: number;
    minShore?: number; grade?: number; behavior?: string; motion?: string; frightened?: readonly string[];
    via?: { x: number; z: number } | null; taps: readonly number[] };
  lureKey?: string | null;
  reelAt: number;
  caught: boolean;
  dry?: boolean;
  lure?: { x: number; z: number };
  sample?: { mm: number; grams: number };
  lureProfile?: readonly [shape: number, scale: number];
  target?: { x: number; z: number };
}
export interface FishingMotion extends RodAction {
  /** World controller converts its water target to Kordi's local model units. */
  distance: number;
  lateral?: number;
  /** Small pitch offset while the player raises or lowers their aim. */
  aimPitch?: number;
  waterY: number;
  reduced: boolean;
  /** Dimensions of the specimen in the mascot's local units, once fitted for its hands. */
  catchGrip?: CatchGrip;
  catchShownAt?: number;
}
export interface CatchGrip {
  /** The head is already above the tail in the source mesh. */
  upright?: boolean;
  mouth: readonly [number, number, number];
  /** Rest-pose surface points in fitted specimen coordinates, left then right. */
  support?: readonly [readonly [number, number, number], readonly [number, number, number]];
  palmSpan: number;
  belly: number;
  /** Half extents including the animated fins and tail in either direction. */
  clearance: readonly [number, number, number];
  /** Slices along the fish, including morphs: centre X/Z, half width/height/depth. */
  sections?: readonly (readonly [number, number, number, number, number])[];
  /** How much effort the pose suggests (a visual cue, not a gameplay weight). */
  effort: number;
}
export const CATCH_SHOW_MS = 3400;
// Local +Z is forward. Leave room for the torso and clothes at the belly.
export const CATCH_BODY_FRONT = 0.59;

const smooth = (value: number, start: number, end: number) => {
  const x = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return x * x * (3 - 2 * x);
};

// Spread a few grams through 100 kg across the rod's usable bend. The hand
// pose uses a separate scale so a trout still fits comfortably in the mittens.
export function reelLoad(grams: number) {
  return Math.min(1, Math.log1p(grams / 100) / Math.log(1001));
}

export function reelDrag(load: number) {
  return smooth(load, .4, .82);
}

// Seconds after confirmation. The drag sound and the rod share these peaks.
export const REEL_TUGS = [.11, .31] as const;

function reelSurge(t: number) {
  return smooth(t, .18, REEL_TUGS[1]) * (1 - smooth(t, .33, .51));
}

/** One clock for the transfer from the hook, two-handed display and pocketing the catch. */
export function catchPose(state: FishingMotion, now: number) {
  const elapsed = now - (state.catchShownAt ?? state.reelAt);
  const grip = state.catchGrip;
  if (!state.caught || !state.reelAt || !grip || elapsed < 0 || elapsed >= CATCH_SHOW_MS) return null;
  const effort = grip.effort;
  const load = smooth(effort, .64, 1);
  const hands = smooth(elapsed, 440 + 100 * effort, 890 + 310 * effort + 150 * load);
  const raise = smooth(elapsed, 700 + 160 * effort, 1120 + 400 * effort + 250 * load);
  const pocket = smooth(elapsed, 2730, 3210);
  const release = smooth(elapsed, 3160, CATCH_SHOW_MS);
  const stow = smooth(elapsed, 2620, 3190);
  const turn = smooth(elapsed, 460 + 60 * load, 1250 + 60 * load);
  const framing = turn * (1 - smooth(elapsed, 2860, CATCH_SHOW_MS));
  const brace = state.reduced ? 0 : effort * smooth(elapsed, 210, 620) * (1 - smooth(elapsed, 780 + 220 * load, 1520 + 260 * load));
  const strain = state.reduced ? 0 : load * raise * (1 - pocket) * (.008 * Math.sin(elapsed * .026) + .005 * Math.sin(elapsed * .039));
  // Brace with the torso. Subtracting fin height here as well as at the
  // palms used to drag the hands below the feet during a heavy transfer.
  const centerY = .56 + (.21 - .062 * effort) * raise + strain;
  return {
    hands, pocket, brace, load,
    // The free mitten scoops first. Keep the other on the cork until the line goes slack.
    leftWeight: smooth(hands, .24, .68) * (1 - release),
    armWeight: smooth(hands, .69, .99) * (1 - release),
    onLine: hands < .69,
    rodScale: 1 - smooth(hands, .69, .94) * (1 - release),
    framing,
    // Bank slightly through the turn and settle under the load.
    bank: state.reduced ? 0 : .075 * Math.sin(Math.PI * turn) * (1 - stow),
    pull: state.reduced ? 0 : effort * smooth(elapsed, 60, 380) * (1 - smooth(elapsed, 480, 970))
      + .57 * load * reelSurge((now - state.reelAt) / 1000),
    x: .02 - .50 * stow,
    y: centerY * (1 - stow) + .23 * stow,
    z: CATCH_BODY_FRONT + grip.clearance[2] * (1 - pocket),
    support: grip.support, sections: grip.sections,
    span: grip.palmSpan * (1 - pocket), belly: grip.belly * (1 - pocket), mouth: grip.mouth,
    clearance: grip.clearance, upright: grip.upright,
  };
}

/** Place the entire fish in front, even as it spins off the line and shrinks into the bag. */
export function placeCatch(show: NonNullable<ReturnType<typeof catchPose>>, bob: { x: number; y: number; z: number }, wriggle: number) {
  const h = show.hands;
  const scale = 1 - show.pocket ** 2;
  const roll = show.upright ? 0 : 0.045 + (1.125 - .48 * show.load) * (1 - h);
  const [mx, my, mz] = show.mouth;
  const pivot = [mx * (h - 1), my * (h - 1), mz * (h - 1)] as const;
  // Yaw follows roll. Project the rotated bounds and the moving mouth pivot onto +Z.
  const ax = -Math.sin(wriggle) * Math.cos(roll);
  const ay = Math.sin(wriggle) * Math.sin(roll);
  const az = Math.cos(wriggle);
  const [w, height, d] = show.clearance;
  const x = bob.x + (show.x - bob.x) * h;
  const pivotDepth = ax * pivot[0] + ay * pivot[1] + az * pivot[2];
  let rear = scale * (Math.abs(ax)*w + Math.abs(ay)*height + Math.abs(az)*d - pivotDepth);
  if (show.sections && h > .25) {
    // Only the portion overlapping the mascot needs clearance. A hammerhead's
    // far cheek or a ray's wing can pass beside the shoulder.
    const bx = az * Math.cos(roll), by = -az * Math.sin(roll), bz = Math.sin(wriggle);
    const origin = x + scale * (bx*pivot[0] + by*pivot[1] + bz*pivot[2]);
    let depth = 0;
    for (const [cx, cz, rx, ry, rz] of show.sections) {
      const edge = Math.abs(origin + scale * (bx*cx + bz*cz))
        - scale * (Math.abs(bx)*rx + Math.abs(by)*ry + Math.abs(bz)*rz);
      const back = scale * (Math.abs(ax)*rx + Math.abs(ay)*ry + az*rz - ax*cx - az*cz - pivotDepth);
      depth = Math.max(depth, back * (1 - smooth(edge, .55, .78)));
    }
    rear += (depth - rear) * smooth(h, .25, .85);
  }
  const z = Math.max(bob.z * (1 - h) + CATCH_BODY_FRONT * h, CATCH_BODY_FRONT + rear);
  const y = bob.y - .102 + (show.y - bob.y + .102) * h;
  // Use the same pivot and XYZ rotation as the rendered hook. Every point
  // stays attached while the fish rolls, twists and moves into the bag.
  function contact(point: readonly [number, number, number]) {
    const px = point[0] + pivot[0];
    const py = point[1] + pivot[1];
    const pz = point[2] + pivot[2];
    const lateral = px * Math.cos(roll) - py * Math.sin(roll);
    return {
      x: x + scale * (lateral * Math.cos(wriggle) + pz * Math.sin(wriggle)),
      y: y + scale * (px * Math.sin(roll) + py * Math.cos(roll)),
      z: z + scale * (pz * Math.cos(wriggle) - lateral * Math.sin(wriggle)),
    };
  }
  return {
    x, y, z, roll, scale, pivot,
    left: contact(show.support?.[0] ?? [-show.span, -show.belly, 0]),
    right: contact(show.support?.[1] ?? [show.span, -show.belly, 0]),
    lip: contact(show.mouth),
  };
}
export const IDLE_ROD: RodAction = { castAt: 0, biteAt: 0, endAt: 0, reelAt: 0, caught: false };

export function rodLineActive(state: RodAction, now: number) {
  if (state.reelAt) return state.reelAt > 0 && now >= state.reelAt && now - state.reelAt < 940;
  return state.castAt > 0 && (state.pendingReelAt != null || state.encounter?.outcome === "empty" || now <= state.endAt + 580);
}

export function nibbleOffsets(waitMs: number): readonly number[] {
  if (waitMs >= 4800) return [2100, 1350, 600];
  if (waitMs >= 3900) return [1420, 680];
  return [820];
}

export function rodPose(state: FishingMotion, now: number, reduced = false) {
  const wallTime = now;
  now = state.pendingReelAt ?? now;
  const tossAt = state.tossAt ?? state.castAt;
  const t = (now - tossAt) / 1000,
    reel = (now - state.reelAt) / 1000;
  const landed = Math.min(1, Math.max(0, (t - 0.27) / 0.59));
  const biting = state.encounter?.outcome !== "stolen" && !state.dry && !state.reelAt && state.biteAt > 0 && now >= state.biteAt && now <= state.endAt;
  const wait = state.biteAt - state.castAt;
  const beforeBite = state.biteAt - now;
  let nibble = 0;
  if (!state.dry && !state.reelAt && t > 0.86 && beforeBite > 0) {
    for (const offset of state.encounter?.taps ?? nibbleOffsets(wait)) {
      nibble = Math.max(nibble, 1 - Math.abs(beforeBite - offset) / 150);
    }
  }
  const deployed = rodLineActive(state, now);
  const pulling = Boolean(state.reelAt && deployed);
  const cast = !state.reelAt && deployed;
  const toss = cast && t >= 0 && t < 0.86;
  const ease = (x: number) => {
    const v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  };
  const input = state.pendingReelAt ?? state.reelInputAt;
  const tension = input == null ? 0 : ease(((state.reelAt || wallTime) - input) / 180) * (pulling ? 1 - ease(reel / .23) : 1);
  const reach = smooth(Math.hypot(state.distance, state.lateral ?? 0), .8, 5.4);
  const lift = pulling
    ? (.73 + .32 * reach) * Math.sin(Math.PI * ease(reel / 0.8))
    : toss
      ? (.61 + .36 * reach) * Math.sin(Math.PI * ease(t / 0.31))
      : 0;
  const idle = 0.41 + (state.aimPitch ?? 0);
  const forward = .82 + .38 * reach;
  const castPitch = (age: number) => age < .27
    ? idle - (idle + .36) * ease(age / .27)
    : age < .5 ? -.36 + (forward + .36) * ease((age - .27) / .23)
    : forward - (forward - .75) * ease((age - .5) / .34);
  const tug = (at: number) => state.encounter?.outcome !== "stolen" && !state.dry && state.biteAt > 0
    && at >= state.biteAt && at <= state.endAt ? .12 * Math.sin((at - state.biteAt) * .014) : 0;
  let pitch = cast ? castPitch(t) + tug(now) : idle;
  if (pulling) {
    // Start at the actual angle of the rod, even on a mid-cast withdrawal.
    const at = input ?? state.reelAt;
    const start = castPitch((at - tossAt) / 1000) + tug(at);
    pitch = start + (idle - start) * ease(reel / .91)
      - (state.caught ? .72 : .38) * (.77 + reach * .36) * Math.sin(Math.PI * ease(reel / .91));
  }
  if (deployed) pitch -= tension * .21;
  if (reduced) pitch = pulling ? 0.38 : cast ? 0.73 : 0.41 + (state.aimPitch ?? 0);
  const releaseAtReel = Math.min(1, Math.max(0, ((input ?? state.reelAt) - tossAt - 270) / 590));
  const expired = cast && state.encounter?.outcome !== "empty" ? ease((now - state.endAt) / 580) : 0;
  pitch += (idle - pitch) * expired;
  // A heavy fish resists near the surface before breaking water. Keep the
  // entire retrieve inside the 940 ms line lifetime, even at maximum range.
  const load = pulling && state.caught && !reduced
    ? state.sample ? reelLoad(state.sample.grams) : state.catchGrip?.effort ?? 0
    : 0;
  const drag = reelDrag(load);
  const surge = drag * reelSurge(reel);
  pitch += .25 * surge;
  const retrieve = ease((reel - .36 * drag) / (.49 + .20 * reach + .025 * load - .14 * drag));
  const biteFlex = biting ? .12 * ease((now - state.biteAt) / 85) : 0;
  let flex = reduced ? 0 : biteFlex + .045 * nibble;
  if (!reduced && pulling && state.caught) {
    const initial = .12 * ease(((input ?? state.reelAt) - state.biteAt) / 85);
    const strike = smooth(reel, 0, REEL_TUGS[0]);
    const give = smooth(reel, REEL_TUGS[0], .2) * (1 - smooth(reel, .2, REEL_TUGS[1]));
    const release = 1 - smooth(reel, .18 + .25 * drag, .54 + .31 * drag);
    // A light tip springs back quickly. Under load the spool gives, then catches again.
    const flick = .052 * (1 - load) * Math.sin(54 * reel) * Math.exp(-6 * reel);
    flex = (initial + strike * (.16 + .72 * load + flick)) * (1 - .35 * drag * give) * release;
  }
  const progress = pulling ? releaseAtReel * (1 - retrieve) : cast ? landed * (1 - expired) : 0;
  // A distant float skims towards the angler before lifting. Blend the
  // outgoing arc into an interrupted cast without snapping to the water.
  const returnBlend = pulling ? ease(reel / .18) : 0;
  const arc = reduced ? 0 : 4 * progress * (1 - progress);
  const height = arc * ((.24 + .61 * reach) * (1 - returnBlend)
    + returnBlend * (.16 + .24 * reach - .38 * reach * progress));
  const sweep = arc * (.055 + .14 * reach) * (1 - 1.8 * returnBlend);
  const tilt = arc * (.38 + reach * .53) * (1 - 2 * returnBlend);
  // A wake expands from the contact point, even while the float travels back.
  const impact = pulling ? reel : t - .86;
  const wet = pulling ? releaseAtReel >= 1 : cast;
  const splash = wet && !reduced && impact >= 0 ? Math.max(0, 1 - impact / (pulling ? .56 : .44)) : 0;
  // The tip remains readable. Reeling releases the actual dip at input, never a new full plunge.
  const biteAge = (input ?? now) - state.biteAt;
  const dipped = biting || (pulling && state.caught);
  const dip = dipped ? (reduced ? 1 : ease(biteAge / 105)) * (pulling ? 1 - ease(reel / .14) : 1) : 0;
  const depth = .09 * dip;
  return { flex, drag, surge, height, sweep, tilt, depth, nibble, pitch, lift: reduced ? 0 : lift + (deployed ? .16 * tension : 0), progress, biting, pulling, toss, cast, splash, reel };
}
