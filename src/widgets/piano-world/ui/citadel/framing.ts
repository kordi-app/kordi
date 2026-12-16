import { Box3, MathUtils, Ray, Vector3, type Vector3Like } from "three";
import { cameraWalls, turrets } from "../../engine/citadel";

export const defaultPitch = Math.atan(0.3);
export const minPitch = -Math.PI / 6;
export const maxPitch = Math.PI / 4;
const focus = 1.55;

// Sweep the camera along its arm. Testing just the endpoint would let it
// pass through a room wall and end up on the other side. Leave space for
// the near plane and the stone trim. Reuse the same bounds on every frame.
const walls = cameraWalls.map(({ x, z, w, d, top, h }) => new Box3(
  new Vector3(x - w / 2, top - h, z - d / 2),
  new Vector3(x + w / 2, top, z + d / 2),
).expandByScalar(0.18));
const ray = new Ray();
const hit = new Vector3();

function wallLimit(origin: Vector3, dx: number, dz: number, elevation: number, arm: number) {
  const horizontal = Math.cos(elevation);
  ray.origin.copy(origin);
  ray.direction.set(dx * horizontal, Math.sin(elevation), dz * horizontal);
  let limit = arm;
  for (const wall of walls) {
    if (ray.intersectBox(wall, hit)) limit = Math.min(limit, hit.distanceTo(ray.origin));
  }
  // Round tower walls have a circular footprint. A bounding box would
  // pull the camera in at empty corners beside the stairs.
  for (const { x, z, r, base, height } of turrets) {
    const rx = x - origin.x, rz = z - origin.z;
    const across = rx * dz - rz * dx;
    const radius = r + 0.25;
    if (Math.abs(across) >= radius) continue;
    const along = rx * dx + rz * dz;
    const entry = (along - Math.sqrt(radius * radius - across * across)) / horizontal;
    if (entry <= 0 || entry >= limit) continue;
    const y = origin.y + ray.direction.y * entry;
    if (y >= base && y <= base + height) limit = entry;
  }
  return Math.max(0.1, limit);
}

export function createKeepCamera() {
  return { x: 0, z: 0, yaw: 0, height: 0, pitch: defaultPitch, distance: 0, velocity: 0, ready: false };
}

// Critically damped travel. Ease into a corner quickly and let the view
// open more slowly. Never carry momentum through a wall or a teleport.
function easeDistance(state: ReturnType<typeof createKeepCamera>, target: number, limit: number, dt: number) {
  if (!state.ready || Math.abs(target - state.distance) < 0.0001) {
    state.velocity = 0;
    return target;
  }
  const gap = state.distance - target;
  const rate = gap > 0 ? 36 : 11;
  const velocity = gap * state.velocity > 0 ? 0 : state.velocity;
  const slope = velocity + rate * gap;
  const decay = Math.exp(-rate * dt);
  const next = target + (gap + slope * dt) * decay;
  const distance = gap > 0 ? MathUtils.clamp(next, target, limit) : Math.min(next, target);
  state.velocity = next === distance ? (velocity - rate * slope * dt) * decay : 0;
  return distance;
}

/** Keep the player's chosen heading even when scenery blocks the view. */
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
  const blend = state.ready ? 1 - Math.exp(-dt * 16) : 1;
  // Follow input through the shortest arc across the ±π seam.
  const turn = Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw));
  state.yaw = state.ready ? state.yaw + turn * blend : yaw;
  state.pitch = MathUtils.lerp(state.pitch, MathUtils.clamp(pitch, minPitch, maxPitch), blend);
  state.height = state.ready
    ? Math.min(player.y + 0.38, ground + MathUtils.clamp((state.height - ground) * Math.exp(-dt * 12), -0.32, 0.32))
    : ground;
  // When looking up, stop the orbit above the floor and continue turning
  // the view about the eye. Never shorten the arm to clear the floor.
  const arm = Math.hypot(offset.z, offset.y - focus);
  const elevation = Math.max(state.pitch, Math.asin((0.45 - focus) / arm));
  const dx = Math.sin(state.yaw), dz = Math.cos(state.yaw);
  look.set(player.x, state.height + focus, player.z);
  const limit = wallLimit(look, dx, dz, elevation, arm);

  // A doorway edge can cross the whole arm in a single frame. Check the
  // requested heading and a short step sideways before the eased orbit
  // catches up. Always respect the wall on the current frame.
  let target = limit;
  const sideways = (player.x - state.x) * dz - (player.z - state.z) * dx;
  if (state.ready && dt > 0 && (Math.abs(sideways) > 0.0001 || Math.abs(turn) > 0.001)) {
    const step = MathUtils.clamp(sideways * 0.12 / dt, -0.6, 0.6);
    eye.set(player.x + dz * step, look.y, player.z - dx * step);
    target = wallLimit(eye, Math.sin(yaw), Math.cos(yaw), elevation, limit);
  }
  state.x = player.x;
  state.z = player.z;
  let distance = easeDistance(state, target, limit, dt);
  // At point-blank range carry the lens over the back of Kordi's head.
  // Lift both ends together so a close wall never steers the view.
  if (distance < 3.6) {
    const headroom = 1.07 + 0.55 * Math.max(0, state.pitch - defaultPitch);
    look.y += (headroom + Math.max(0, player.y - state.height)) * (1 - MathUtils.smoothstep(distance, 0.6, 3.6));
    const raisedLimit = wallLimit(look, dx, dz, elevation, distance);
    if (raisedLimit < distance) state.velocity = 0;
    distance = raisedLimit;
  }
  const range = distance * Math.cos(elevation);
  eye.set(player.x + dx * range, look.y + distance * Math.sin(elevation), player.z + dz * range);
  if (elevation !== state.pitch) {
    const along = distance * Math.cos(state.pitch);
    look.set(eye.x - dx * along, eye.y - distance * Math.sin(state.pitch), eye.z - dz * along);
  }
  state.distance = distance;
  state.ready = true;
}

// Fixed per viewport.
export function keepZoom(aspect: number) {
  return MathUtils.clamp(0.94 * aspect, 0.46, 0.6);
}
