import { lerpAngle } from "../engine/physics";
import type { RemotePlayer } from "./protocol";

type Pose = Pick<RemotePlayer, "x" | "y" | "z" | "h" | "ride">;
type Sample = Pose & { time: number };

const TICK = 100;
const DELAY = 135;
const MAX_GAP = 350;

/** Play the server's 10 Hz samples on a short, steady timeline. Never predict past a stop. */
export class RemoteMotion {
  private samples: Sample[] = [];
  private pose: Pose = { x: 0, z: 0, h: 0 };
  reset = false;

  sample(target: Pose, now: number) {
    const queue = this.samples;
    const last = queue[queue.length - 1];
    this.reset = false;
    if (!last || last.x !== target.x || last.y !== target.y || last.z !== target.z || last.h !== target.h || last.ride !== target.ride) {
      const { x, y, z, h } = target;
      const gap = last ? now - last.time : 0;
      let time = now;
      if (!last || Math.hypot(x-last.x, z-last.z, (y ?? 0)-(last.y ?? 0)) > 4) {
        // Arrival or teleport. Do not walk across the map or trigger a jump animation.
        queue.length = 0;
        this.reset = true;
      } else if (gap > MAX_GAP) {
        // Stationary players send nothing. Resume from rest without replaying the idle gap.
        queue.length = 0;
        queue.push({ ...last, time: now - DELAY });
      } else if (gap < 30) {
        // Two packets delivered in one frame belong to the same visual sample.
        time = last.time;
        queue.pop();
      } else {
        // Absorb delivery jitter but keep missed ticks and correct any long-term drift.
        const expected = Math.max(1, Math.round(gap / TICK)) * TICK;
        time = last.time + expected + (gap - expected) * .25;
      }
      queue.push({ x, y, z, h, time, ride: target.ride });
    }
    const at = now - DELAY;
    while (queue.length > 1 && queue[1].time <= at) queue.shift();
    const a = queue[0], b = queue[1];
    if (!b) return a;
    const t = Math.max(0, (at - a.time) / (b.time - a.time));
    this.pose.x = a.x + (b.x - a.x) * t;
    this.pose.z = a.z + (b.z - a.z) * t;
    this.pose.y = a.y === undefined || b.y === undefined ? b.y : a.y + (b.y - a.y) * t;
    // Board immediately and release at the next sample, when the reported
    // height takes over. The deck itself is ahead of the motion buffer.
    this.pose.ride = b.ride ?? a.ride;
    this.pose.h = lerpAngle(a.h, b.h, t);
    return this.pose;
  }
}
