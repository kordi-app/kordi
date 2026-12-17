import { MathUtils } from "three";
import { VILLAGERS } from "../../engine/interactables";
import type { Keeper } from "./conversation";

const { clamp, damp, smoothstep } = MathUtils;
export function keeperPose() {
  return {
    near: false, talking: false, time: 0, greeting: 10, attention: 0,
    chest: 0, lean: 0, turn: 0, pitch: 0, tilt: 0, eyes: 1,
    right: 0, left: 0, wave: 0,
  };
}

type Pose = ReturnType<typeof keeperPose>;

// One approach gets one greeting. The wider exit radius keeps a small step
// back from the shop from restarting the gesture.
export function moveKeeper(
  pose: Pose, npc: Keeper, player: { x: number; z: number }, yaw: number,
  conversation: Keeper | null, reduced: boolean, delta: number,
) {
  const dt = Math.min(delta, .1);
  const lumi = npc === "lumi";
  const dx = player.x - VILLAGERS[npc].x;
  const dz = player.z - VILLAGERS[npc].z;
  const distance = Math.hypot(dx, dz);
  const other = VILLAGERS[lumi ? "apothecary" : "lumi"];
  const closer = distance < Math.hypot(player.x - other.x, player.z - other.z);
  const talking = conversation === npc;
  const offset = Math.atan2(dx, dz) - yaw;
  const bearing = Math.atan2(Math.sin(offset), Math.cos(offset));
  const near = talking || (!conversation && closer && distance < (pose.near ? 4.7 : 3.6)
    && Math.abs(bearing) < (pose.near ? 2 : 1.65));
  if (pose.greeting > 1.8 && ((near && !pose.near) || (talking && !pose.talking))) pose.greeting = 0;
  pose.near = near;
  pose.talking = talking;
  pose.greeting = reduced ? 10 : pose.greeting + dt;
  pose.time += reduced ? 0 : dt;

  const t = pose.time;
  const arrive = pose.greeting;
  const attend = reduced ? Number(near) : damp(pose.attention, Number(near), 5.8, dt);
  pose.attention = attend;
  const work = 1 - attend;
  const breath = reduced ? 0 : Math.sin(t * (lumi ? 2 : 2.32) + .23 * Math.sin(.91 * t));
  const read = reduced ? 0 : Math.sin(1.19 * t + .37 * Math.sin(2.38 * t));
  const inspect = reduced ? 0 : smoothstep(Math.sin(t * 1.39), -.48, .85);
  // Finish a gesture even when the player runs past mid-wave.
  const nod = smoothstep(arrive, .18, .46) * (1 - smoothstep(arrive, .46, .88));
  const raise = smoothstep(arrive, .09, .48) * (1 - smoothstep(arrive, 1.15, 1.61));
  const target = near ? clamp(bearing, -1.1, 1.1) : lumi ? .13 + .145 * read : -.25 - .18 * inspect;
  const facing = reduced ? target : damp(pose.turn + pose.chest, target, 7, dt);
  pose.chest = reduced ? facing * .38 : damp(pose.chest, facing * .38, 4, dt);
  pose.turn = facing - pose.chest;
  pose.lean = .018 * breath + (lumi ? .06 : .028) * nod;
  pose.pitch = work * (lumi ? .155 + .019 * read : .11 - .085 * inspect) - attend * .115 + nod * (lumi ? .24 : .13);
  pose.tilt = (lumi ? -.043 : .075) * (work + raise) + .013 * breath;
  const cycle = lumi ? 4.72 : 3.87;
  const blink = (t + (lumi ? .4 : 1.83) + .17 * Math.sin(t * .83)) % cycle;
  pose.eyes = reduced ? 1 : .08 + .92 * smoothstep(Math.abs(blink - .1), .009, .098);
  // The tuning fork follows the score. Moa tilts her sample in the light
  // and greets the visitor with her empty hand.
  pose.right = lumi ? .085 * read * work - .19 * raise : -.31 * inspect * work - .09 * attend;
  pose.left = lumi ? -.09 * work + .045 * attend : -.73 * raise + .038 * breath;
  pose.wave = lumi ? 0 : raise * (.91 + .23 * Math.sin((arrive - .45) * 13));
}
