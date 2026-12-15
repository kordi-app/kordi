import { MathUtils, type Vector3, type Vector3Like } from "three";
import { bays, chambers } from "../../engine/citadel";
import { terrainCameraClearance } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { keepScenery } from "./scenery";

const interiors = [
  ...bays.map(({ x, y, z, face }) => ({
    front: { face, x },
    x1: x - 2.5,
    x2: x + 2.5,
    z1: z - 2.4,
    z2: z + 2.4,
    y,
    ceiling: y + 4.5,
  })),
  ...chambers.map((room) => ({ ...room, front: null })),
];

function wallDistance(value: number, direction: number, min: number, max: number) {
  if (Math.abs(direction) < 0.0001) return Infinity;
  return ((direction > 0 ? max : min) - value) / direction;
}

export const defaultPitch = Math.atan(0.3);
export const minPitch = -Math.PI / 6;
export const maxPitch = Math.PI / 4;
const focus = 1.55;
const radius = 0.16;
const releaseDelay = 0.18;

function clearDistance(
  player: Vector3Like,
  height: number,
  dx: number,
  dy: number,
  dz: number,
  limit: number,
  x = player.x,
  z = player.z,
) {
  // At an open doorway the camera can trail the player through the aperture.
  // Ease it in on approach and keep it inside once past the threshold.
  for (const room of interiors) {
    if (height < room.y - 0.4 || height + 1.9 > room.ceiling) continue;
    const outside = Math.max(room.x1 - x, x - room.x2, room.z1 - z, z - room.z2, 0);
    if (outside > 3) continue;
    const edge = Math.min(wallDistance(x, dx, room.x1, room.x2), wallDistance(z, dz, room.z1, room.z2));
    const opening = !room.front || (room.front.face * dz > 0 && Math.abs(x + dx * edge - room.front.x) < 1.28);
    limit = Math.min(limit, Math.max(opening ? 0.96 : 0.21, edge - 0.08) + 4 * outside);
  }
  const scenery = keepScenery(player);
  // At full reach allow about 0.33 of lateral lead. A wider sweep reacts to
  // the opposite side of a passage before anything crosses the sightline.
  const taper = 24;
  for (let d = radius; d <= limit + radius; d += radius) {
    const at = Math.min(d, limit);
    const px = x + dx * at,
      py = height + focus + dy * at,
      pz = z + dz * at;
    const search = radius + (limit - at) / taper;
    let gap = terrainCameraClearance(TERRAINS.citadel, px, py, pz, search, dx, dz, radius);
    if (scenery && gap > 0 && at > 0.4) gap = terrainCameraClearance(scenery, px, py, pz, gap, dx, dz, radius);
    if (gap < search) {
      if (gap <= radius) return Math.max(0.05, at - radius + gap);
      limit = Math.min(limit, at + (gap - radius) * taper);
    }
    if (at >= limit) break;
  }
  return limit;
}

export function createKeepCamera() {
  return { yaw: 0, height: 0, pitch: defaultPitch, distance: 0, localScale: 1, hold: 0, ready: false, x: 0, z: 0, ground: 0 };
}

export function followKeep(
  state: ReturnType<typeof createKeepCamera>,
  eye: Vector3,
  look: Vector3,
  player: Vector3Like,
  floor: number,
  yaw: number,
  offset: Vector3Like,
  dt: number,
  pitch = defaultPitch,
) {
  const ground = Math.min(floor, player.y + 0.3);
  // Preserve continuous mouse turns, including fast sweeps across +/- pi.
  const turn = yaw - state.yaw;
  const blend = state.ready ? 1 - Math.exp(-dt * 16) : 1;
  state.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  state.pitch = MathUtils.lerp(state.pitch, MathUtils.clamp(pitch, minPitch, maxPitch), blend);
  state.height = state.ready
    ? Math.min(player.y + 0.38, ground + MathUtils.clamp((state.height - ground) * Math.exp(-dt * 12), -0.32, 0.32))
    : ground;
  const dx = Math.sin(state.yaw),
    dz = Math.cos(state.yaw),
    dy = Math.tan(state.pitch);
  // Sweep in horizontal map units, but damp the actual camera distance.
  // Looking up and down in clear space must never trigger wall recovery.
  const arm = Math.hypot(offset.z, offset.y - focus);
  const horizontal = Math.cos(state.pitch);
  const span = arm * horizontal;
  const reach = clearDistance(player, state.height, dx, dy, dz, span);
  // Check a short distance ahead along the walk, including a descent off
  // the deck. Ease towards a corner before it hits the near plane.
  const vx = player.x - state.x,
    vz = player.z - state.z,
    vy = ground - state.ground;
  const step = Math.hypot(vx, vy, vz);
  let desired = reach;
  if (state.ready && dt > 0 && step > 0.0001 && step < 1.8) {
    const lead = Math.min(0.16 / dt, 1.15 / step);
    desired = Math.min(
      desired,
      clearDistance(player, state.height + vy * lead, dx, dy, dz, span, player.x + vx * lead, player.z + vz * lead),
    );
  }
  state.x = player.x;
  state.z = player.z;
  state.ground = ground;
  // Pull in before clipping. Wait for a continuous opening before extending
  // so the gaps between posts cannot repeatedly kick the camera backwards.
  const limit = reach === span ? arm : reach / horizontal;
  const target = desired === span ? arm : desired / horizontal;
  if (!state.ready) {
    state.distance = limit;
    state.hold = 0;
  } else if (target < state.distance) {
    state.distance = Math.min(limit, MathUtils.damp(state.distance, target, 10, dt));
    state.hold = releaseDelay;
  } else {
    state.hold = Math.max(0, state.hold - dt);
    if (!state.hold) state.distance = MathUtils.damp(state.distance, target, 3.4, dt);
  }
  state.ready = true;
  look.set(player.x, state.height + focus, player.z);
  const distance = state.distance * horizontal;
  eye.set(look.x + dx * distance, look.y + dy * distance, look.z + dz * distance);
  // Match the free view's projection even when the eye has to stop at a wall.
  // Keep a little depth in front of the near plane at very tight corners.
  const depth = Math.max(0.3, state.distance);
  state.localScale = depth / arm;
  return depth - state.distance;
}

// Fixed per viewport. Collision changes only the length of the arm.
export function keepZoom(aspect: number) {
  return MathUtils.clamp(0.94 * aspect, 0.46, 0.6);
}
