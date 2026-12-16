import { MathUtils, type Vector3Like } from "three";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";

// Leave the player's heading alone until both walking and looking stop.
const stillDelay = 0.38;
const step = Math.PI / 30;

function blocked(pivot: Vector3Like, yaw: number, span: number, rise: number, wide: boolean) {
  const dx = span * Math.sin(yaw), dz = span * Math.cos(yaw);
  const arm = Math.hypot(span, rise);
  const count = Math.ceil(arm / 0.32);
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const pad = wide ? Math.min(0.65, 0.17 + 1.9 * Math.min(t, 1 - t)) : 0.17;
    if (terrainCameraBlocked(TERRAINS.citadel, pivot.x + dx * t, pivot.y + rise * t, pivot.z + dz * t, pad, "sightline"))
      return true;
  }
  return false;
}

function openTurn(pivot: Vector3Like, yaw: number, span: number, rise: number) {
  // The first open heading on either side is the shortest way round.
  for (let i = 1; i <= 30; i++) {
    const angle = i * step;
    if (!blocked(pivot, yaw + angle, span, rise, true)) return angle;
    if (!blocked(pivot, yaw - angle, span, rise, true)) return -angle;
  }
  return 0;
}

export function createKeepSight() {
  return {
    stillFor: 0, start: 0, turn: 0, elapsed: 0, bias: 0,
    lastYaw: 0, lastPitch: 0, x: 0, y: 0, z: 0,
  };
}

/** Rotate along the orbit. Never interpolate the eye through its centre. */
export function keepHeading(
  sight: ReturnType<typeof createKeepSight>, pivot: Vector3Like, span: number, rise: number,
  yaw: number, pitch: number, previous: number, ready: boolean, dt: number,
) {
  const moving = pivot.x !== sight.x || pivot.z !== sight.z || Math.abs(pivot.y - sight.y) > 0.1 * dt;
  sight.x = pivot.x;
  sight.y = pivot.y;
  sight.z = pivot.z;
  const manual = yaw !== sight.lastYaw || pitch !== sight.lastPitch;
  if (!ready) {
    sight.bias = sight.turn = sight.stillFor = 0;
    sight.lastYaw = yaw;
    sight.lastPitch = pitch;
    return yaw;
  }

  if (moving || manual) {
    // Take over at the current angle, with no snap back to the obstructed one.
    if (sight.turn) sight.bias = previous - sight.lastYaw;
    sight.turn = sight.stillFor = 0;
  }
  sight.lastYaw = yaw;
  sight.lastPitch = pitch;

  if (!sight.turn) {
    const diff = yaw + sight.bias - previous;
    const delta = Math.atan2(Math.sin(diff), Math.cos(diff));
    const heading = previous + delta * (1 - Math.exp(-16 * dt));
    if (moving || manual || Math.abs(delta) > 0.01) return heading;
    sight.stillFor += dt;
    if (sight.stillFor < stillDelay) return heading;
    sight.stillFor = 0;
    if (!blocked(pivot, heading, span, rise, false)) return heading;
    sight.turn = openTurn(pivot, heading, span, rise);
    if (!sight.turn) return heading;
    sight.start = heading;
    sight.elapsed = 0;
  }

  // Commit to one side through the whole turn to avoid left/right chatter.
  const duration = Math.max(0.32, Math.abs(sight.turn) / 1.9);
  sight.elapsed += dt;
  const heading = sight.start + sight.turn * MathUtils.smoothstep(sight.elapsed, 0, duration);
  if (sight.elapsed >= duration) {
    sight.turn = 0;
    sight.bias = heading - yaw;
  }
  return heading;
}
