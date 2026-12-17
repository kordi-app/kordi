import type { Swing } from "../../engine/meadow-hunt";

// Blade angles are relative to the feet. The shoulder and the torso lead the
// blade, so winding up does not twist the sword out of the mitten.
function key(yaw: number, pitch: number, roll: number, twist: number, lean: number,
  reach: number, lift: number, step: number, bank: number) {
  return { yaw, pitch, roll, twist, lean, reach, lift, step, bank };
}
const ready = key(1.04, .91, -1.22, 0, 0, 0, 0, 0, 0);
const lowGuard = key(-1.21, 1.72, -.18, -.48, .07, .78, -.15, .07, -.045);
const highGuard = key(1.03, .58, -.85, .32, -.04, .63, .78, -.04, .048);
export const cuts = [
  { // Load the sword shoulder, then cut across at waist height.
    wind: key(1.78, 1.31, -.28, .43, -.045, .62, .22, -.05, .07),
    end: key(-1.43, 1.64, -.12, -.61, .12, 1, -.12, .12, -.085),
    guard: lowGuard, lead: .077, follow: .052,
  },
  { // Pick up the low guard on the other side and cut upwards.
    wind: key(-1.51, 1.88, -.38, -.56, .064, .89, -.21, .055, -.09),
    end: key(1.24, .84, -.57, .36, .01, 1, .75, -.07, .084),
    guard: highGuard, lead: .054, follow: .068,
  },
  { // Raise the blade over the shoulder and plant the leading foot.
    wind: key(.68, .03, -1.44, .36, -.14, .76, 1, -.06, .035),
    end: key(-.48, 1.78, -1.53, -.41, .24, 1, -.14, .23, -.085),
    guard: key(-.29, 1.63, -1.38, -.27, .12, .77, -.12, .13, -.045),
    lead: .112, follow: .034,
  },
  { // Chord slash has a deeper coil and a wider follow-through.
    wind: key(1.98, 1.14, -.22, .59, -.08, .74, .45, -.08, .11),
    end: key(-1.68, 1.58, -.12, -.7, .16, 1, .07, .17, -.1),
    guard: lowGuard, lead: .103, follow: .075,
  },
];
type Stance = typeof ready;
const channels = Object.keys(ready) as (keyof Stance)[];
export function createSwordPose() {
  return { ...ready, start: { ...ready }, last: null as Swing | null, recovery: 1, turn: 0, recoil: 0 };
}
type Pose = ReturnType<typeof createSwordPose>;
function blend(pose: Pose, a: Stance, b: Stance, fraction: number) {
  const t = Math.max(0, Math.min(1, fraction));
  const ease = t * t * (3 - 2 * t);
  for (const k of channels) pose[k] = a[k] + (b[k] - a[k]) * ease;
}

/** Hold a finishing guard through hit stop and chain directly into the next
 * wind-up. Only a released combo returns to idle. No pose allocations per frame. */
export function swingPose(pose: Pose, swing: Swing | null, dt: number) {
  if (swing !== pose.last) {
    for (const k of channels) pose.start[k] = pose[k];
    pose.last = swing;
    pose.recovery = 0;
    if (!swing) return;
  }
  if (!swing) {
    if (pose.recovery < 1) {
      pose.recovery = Math.min(1, pose.recovery + dt / .17);
      blend(pose, pose.start, ready, pose.recovery);
    }
    return;
  }
  const { wind, end, guard, lead, follow } = cuts[swing.stage];
  const t = swing.age - swing.contact;
  if (t < -lead) blend(pose, pose.start, wind, swing.age / (swing.contact - lead));
  else if (t < follow) blend(pose, wind, end, (t + lead) / (lead + follow));
  else blend(pose, end, guard, (t - follow) / (swing.duration - swing.contact - follow));
}
