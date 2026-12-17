import type { Swing } from "../../engine/meadow-hunt";

// The hand travels around the torso independently of the cutting edge.
// Angles are in radians, measured from the direction the feet are facing.
function stance(
  [yaw, pitch, roll]: number[], [arc, lift, reach]: number[],
  [twist, lean, bank]: number[], [step, sink]: number[],
) {
  return { yaw, pitch, roll, arc, lift, reach, twist, lean, bank, step, sink };
}

const ready = stance([.79, 1.04, -.48], [1.06, 0, 0], [0, 0, 0], [0, 0]);
const low = stance([-1.34, 1.83, .40], [.30, -.29, .75], [-.70, .11, -.08], [.11, .045]);
const high = stance([1.36, .51, .74], [1.05, .84, .78], [.53, -.075, .07], [.01, -.023]);

export const cuts = [
  { // Cut from above the sword shoulder to the far hip.
    wind: stance([2.12, .84, .64], [1.18, .37, .59], [.53, -.09, .12], [-.055, .065]),
    hit: stance([.07, 1.61, .46], [.50, -.04, 1], [-.38, .15, -.055], [.16, .089]),
    end: stance([-1.76, 1.84, .25], [.19, -.27, .98], [-.87, .19, -.13], [.17, .107]),
    guard: low, lead: .068, follow: .078,
  },
  { // Reverse the low guard and drive upward, carrying the blade past the shoulder.
    wind: stance([-1.64, 1.83, .68], [.23, -.43, .82], [-.79, .15, -.15], [.10, .098]),
    hit: stance([-.08, 1.59, .72], [.54, -.20, 1], [-.20, .087, -.02], [.12, .064]),
    end: stance([1.59, .54, .64], [1.15, .83, .99], [.59, -.06, .135], [.025, -.043]),
    guard: high, lead: .081, follow: .086,
  },
  { // Pause overhead, plant the forward foot and bring the edge down in front.
    wind: stance([1.27, -.12, 1.39], [.96, 1.1, .84], [.56, -.17, .11], [-.083, -.055]),
    hit: stance([-.025, 1.53, 1.15], [.60, .07, 1], [-.30, .21, -.084], [.235, .09]),
    end: stance([-.68, 1.69, 1.10], [.42, -.15, 1], [-.56, .27, -.13], [.24, .12]),
    guard: stance([-.33, 1.66, 1.05], [.60, -.20, .70], [-.29, .11, -.03], [.135, .051]),
    lead: .101, follow: .065,
  },
  { // Wind the whole body into a wide low cut.
    wind: stance([2.49, 1.21, .29], [1.22, .21, .79], [.80, -.081, .14], [-.09, .098]),
    hit: stance([.01, 1.53, .16], [.55, -.07, 1], [-.39, .14, -.02], [.19, .065]),
    end: stance([-2.03, 1.57, -.11], [.21, .12, 1], [-1.05, .16, -.12], [.21, .09]),
    guard: low, lead: .126, follow: .11,
  },
];

type Stance = typeof ready;
const channels = Object.keys(ready) as (keyof Stance)[];
export function createSwordPose() {
  return { ...ready, start: { ...ready }, last: null as Swing | null, recovery: 1, turn: 0, recoil: 0, bound: 0 };
}
type Pose = ReturnType<typeof createSwordPose>;
function ease(t: number) {
  return t * t * (3 - 2 * t);
}

// Two Hermite spans share a velocity at contact. Stop only on a reversal,
// e.g. when the foot finishes planting as the blade passes through the target.
function slice(a: number, b: number, c: number, t: number, lead: number, follow: number) {
  const incoming = (b - a) / lead;
  const outgoing = (c - b) / follow;
  const speed = incoming * outgoing > 0 ? 2 * incoming * outgoing / (incoming + outgoing) : 0;
  const u = t < 0 ? -t / lead : t / follow;
  return b + ((t < 0 ? a : c) - b) * ease(u) + speed * t * (1 - u) ** 2;
}

export function swingPose(pose: Pose, swing: Swing | null, dt: number) {
  // Lift both feet into the finisher and land on the contact frame.
  // This is a short weight transfer, never a jump or an invulnerability window.
  const flight = swing?.stage === 2 ? Math.min(1, swing.age / swing.contact) : 0;
  pose.bound = .68 * flight * (1 - flight);
  if (swing !== pose.last) {
    for (const k of channels) pose.start[k] = pose[k];
    pose.last = swing;
    pose.recovery = 0;
    if (!swing) return;
  }
  if (!swing) {
    if (pose.recovery < 1) {
      pose.recovery = Math.min(1, pose.recovery + dt / .235);
      for (const k of channels) {
        // Release the shoulders first, then bring the point up into guard.
        const t = pose.recovery;
        const mix = ease(k === "yaw" || k === "pitch" ? t * t : t);
        pose[k] = pose.start[k] + (ready[k] - pose.start[k]) * mix;
      }
    }
    return;
  }
  const { wind, hit, end, guard, lead, follow } = cuts[swing.stage];
  const t = swing.age - swing.contact;
  for (const k of channels) {
    // Let the weight transfer begin while the sword is still winding up.
    const delay = k === "yaw" || k === "pitch" || k === "roll" ? 0
      : k === "arc" || k === "lift" ? .014 : .027;
    const before = lead + delay * Math.min(1, (swing.contact - lead) / .105);
    const after = follow - delay * .6;
    if (t < -before) {
      pose[k] = pose.start[k] + (wind[k] - pose.start[k]) * ease(swing.age / (swing.contact - before));
    } else if (t < after) {
      pose[k] = slice(wind[k], hit[k], end[k], t, before, after);
    } else {
      const settle = (t - after) / (swing.duration - swing.contact - after);
      pose[k] = end[k] + (guard[k] - end[k]) * ease(Math.min(1, settle));
    }
  }
}
