import { MathUtils, type Vector3, type Vector3Like } from "three";

export const defaultPitch = Math.atan(0.3);
export const minPitch = -Math.PI / 6;
export const maxPitch = Math.PI / 4;
const focus = 1.55;

export function createKeepCamera() {
  return { yaw: 0, height: 0, pitch: defaultPitch, distance: 0, ready: false };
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
  const span = arm * Math.cos(elevation), rise = arm * Math.sin(elevation);
  look.set(player.x, state.height + focus, player.z);
  const dx = Math.sin(state.yaw), dz = Math.cos(state.yaw);
  eye.set(player.x + dx * span, look.y + rise, player.z + dz * span);
  if (elevation !== state.pitch) {
    const along = arm * Math.cos(state.pitch);
    look.set(eye.x - dx * along, eye.y - arm * Math.sin(state.pitch), eye.z - dz * along);
  }
  state.distance = eye.distanceTo(look);
  state.ready = true;
}

// Fixed per viewport.
export function keepZoom(aspect: number) {
  return MathUtils.clamp(0.94 * aspect, 0.46, 0.6);
}
