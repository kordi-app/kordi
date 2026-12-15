import { MathUtils, type Vector3, type Vector3Like } from "three";
import { cameraHeadroom, terrainCameraBlocked, terrainCameraClearance } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { keepScenery } from "./scenery";

export const defaultPitch = Math.atan(0.3);
export const minPitch = -Math.PI / 6;
export const maxPitch = Math.PI / 4;
const focus = 1.55;
const radius = 0.2;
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
  // An open arch is continuous space, even across two adjoining rooms.
  // The shared collision shell and the visible trim define the first obstruction.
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
  return { yaw: 0, height: 0, pitch: defaultPitch, distance: 0, hold: 0, ready: false, x: 0, z: 0, ground: 0 };
}

// Check the whole raised sightline. A stair landing can cross its middle
// even when the eye itself has plenty of space overhead.
function shoulderLift(player: Vector3Like, pivotY: number, eye: Vector3, distance: number) {
  let lift = Math.max(0, pivotY + 1.85 - eye.y) * (1 - MathUtils.smoothstep(distance, 0, 4.5));
  if (!lift) return 0;
  const scenery = keepScenery(player);
  const steps = Math.ceil(distance / radius);
  for (let i = steps; i > 0 && lift > 0; i--) {
    const t = i / steps;
    const x = MathUtils.lerp(player.x, eye.x, t);
    const y = MathUtils.lerp(pivotY, eye.y, t);
    const z = MathUtils.lerp(player.z, eye.z, t);
    let rise = cameraHeadroom(TERRAINS.citadel, x, y, z, radius, lift * t);
    if (scenery) rise = cameraHeadroom(scenery, x, y, z, radius, rise);
    lift = rise / t;
  }
  return lift;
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
  const turn = Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw));
  const blend = state.ready ? 1 - Math.exp(-dt * 16) : 1;
  state.yaw += turn * blend;
  state.pitch = MathUtils.lerp(state.pitch, MathUtils.clamp(pitch, minPitch, maxPitch), blend);
  state.height = state.ready
    ? Math.min(player.y + 0.38, ground + MathUtils.clamp((state.height - ground) * Math.exp(-dt * 12), -0.32, 0.32))
    : ground;
  // When looking up, stop the orbit above the floor and continue turning
  // the view about the eye. Never shorten the arm to clear the floor.
  const arm = Math.hypot(offset.z, offset.y - focus);
  const elevation = Math.max(state.pitch, Math.asin((0.45 - focus) / arm));
  const dx = Math.sin(state.yaw),
    dz = Math.cos(state.yaw),
    dy = Math.tan(elevation);
  const horizontal = Math.cos(elevation);
  const span = arm * horizontal;
  const reach = clearDistance(player, state.height, dx, dy, dz, span);
  // Probe the approaching turn even when standing still against a wall.
  // Begin retracting before the lens reaches the corner.
  const vx = player.x - state.x,
    vz = player.z - state.z,
    vy = ground - state.ground;
  const step = Math.hypot(vx, vy, vz);
  const anticipation = MathUtils.clamp(turn * (1 - blend), -0.5, 0.5);
  let desired = reach;
  if (state.ready && dt > 0 && step < 1.8 && (step > 0.0001 || Math.abs(anticipation) > 0.001)) {
    const lead = step > 0 ? Math.min(0.16 / dt, 1.15 / step) : 0;
    const ahead = state.yaw + anticipation;
    desired = Math.min(
      desired,
      clearDistance(player, state.height + vy * lead, Math.sin(ahead), dy, Math.cos(ahead), span,
        player.x + vx * lead, player.z + vz * lead),
    );
  }
  state.x = player.x;
  state.z = player.z;
  state.ground = ground;
  // Move the eye itself before it crosses a wall. Never expose a cross
  // section of the room by clipping away architecture behind the player.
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
  const back = state.distance * horizontal;
  const pivotY = state.height + focus;
  eye.set(player.x + dx * back, pivotY + dy * back, player.z + dz * back);
  eye.y += shoulderLift(player, pivotY, eye, state.distance);
  // Decorative trim may extend past the walking collider. Bring the lens
  // just in front of the trim, even at the player's minimum wall distance.
  const scenery = keepScenery(player);
  if (scenery && back < 1 && terrainCameraBlocked(scenery, eye.x, eye.y, eye.z, 0.14)) {
    for (let i = 1; i <= 16; i++) {
      const x = eye.x - dx * i * 0.05, z = eye.z - dz * i * 0.05;
      if (terrainCameraBlocked(TERRAINS.citadel, x, eye.y, z, 0.14)) break;
      if (!terrainCameraBlocked(scenery, x, eye.y, z, 0.14)) {
        eye.set(x, eye.y, z);
        break;
      }
    }
  }
  const along = state.distance * Math.cos(state.pitch);
  look.set(eye.x - dx * along, eye.y - state.distance * Math.sin(state.pitch), eye.z - dz * along);
}

// Fixed per viewport.
export function keepZoom(aspect: number) {
  return MathUtils.clamp(0.94 * aspect, 0.46, 0.6);
}
