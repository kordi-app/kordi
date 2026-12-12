import { hash } from "../../engine/island";
import { lerpAngle } from "../../engine/physics";

export function makeFollowers(seed: number) {
  return Array.from({ length: 2 + Math.floor(hash(seed, 8) * 3) }, (_, i) => ({
    sign: i % 2 ? 1 : -1,
    phase: hash(seed, i + 1) * Math.PI * 2,
    lag: 85 + i * 93 + hash(seed, i + 5) * 67,
    speed: .72 + hash(seed, i + 12) * .61,
    size: .50 + hash(seed, i + 16) * .22,
    heading: NaN, travel: NaN, x: 0, z: 0,
  }));
}

type Follower = ReturnType<typeof makeFollowers>[number];

/** Two stages of steering. The nose turns first, then the path bends.
 * Offsets stay relative to the leader and are clipped against water by the caller. */
export function steer(member: Follower, heading: number, dt: number, time: number, scatter: number, reduced: boolean) {
  const { phase, lag, speed, sign } = member;
  const t = time * speed + phase;
  const glide = reduced ? 0 : Math.sin(t * 1.43 + .7 * Math.sin(t * .68));
  const rate = 1000 / lag;
  const snap = reduced || !Number.isFinite(member.heading) || dt > .5;
  const aim = heading + .19 * glide + sign * scatter * (1 + .28 * speed);
  member.heading = snap ? aim : lerpAngle(member.heading, aim, 1 - Math.exp(-dt * rate * (1 + scatter)));
  member.travel = snap ? heading : lerpAngle(member.travel, member.heading, 1 - Math.exp(-dt * rate));
  const forward = Math.sin(member.travel), lateral = Math.cos(member.travel);
  const side = sign * (.26 + lag * .0005 + .093 * glide + scatter * .57);
  const back = lag * .00172 + (reduced ? 0 : .13 * Math.sin(t * .91) + .045 * Math.sin(t * 3.1));
  member.x = lateral * side - forward * back;
  member.z = -forward * side - lateral * back;
}
