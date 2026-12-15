import { MathUtils, type Vector3, type Vector3Like } from "three";
import { bays, flights, naveWall, piers } from "../../engine/citadel";
import { buildTerrain, terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";

const pierMap = buildTerrain(piers.map(({ x, y, z }) => ({
  foot: { shape: "box", x, z, w: 3.6, d: 3.8 }, bottom: -4, top: y,
})));

function blocked(x: number, y: number, z: number, radius: number) {
  return terrainCameraBlocked(TERRAINS.citadel, x, y, z, radius)
    || (y < 31 && terrainCameraBlocked(pierMap, x, y, z, radius));
}

const { smoothstep, lerp } = MathUtils;
const near = (value: number, inner: number, outer: number) => 1 - smoothstep(Math.abs(value), inner, outer);

// Store a single slope per flight. A low camera following the player down
// into the canal otherwise crosses the steps rising behind the player.
const slopes = flights.map(({ treads, dx, dz }) => {
  const start = treads[0];
  const last = treads[treads.length - 1];
  const length = (last.x - start.x) * dx + (last.z - start.z) * dz;
  return { start, dx, dz, span: dx ? start.d : start.w, length, grade: (last.top - start.top) / length };
});

function clearSteps(eye: Vector3, player: Vector3Like, floor: number) {
  for (const { start, dx, dz, span, length, grade } of slopes) {
    const uphill = (eye.x - player.x) * dx + (eye.z - player.z) * dz;
    if (uphill <= 0) continue;
    const x = player.x - start.x, z = player.z - start.z;
    const along = x * dx + z * dz;
    if (along >= length || along + uphill <= 0) continue;
    const path = near(x * dz - z * dx, span / 2, span / 2 + 2);
    if (!path) continue;
    const base = start.top + grade * Math.max(0, along);
    const atEye = start.top + grade * Math.min(length + 4, along + uphill);
    const influence = path * near(floor - base, .4, 1.5)
      * smoothstep(along, -10, -5) * smoothstep(length - along, 0, 4);
    eye.y += Math.max(0, atEye + 3.4 - eye.y) * influence;
  }
}

// Follow the open side of each arch below the lintel. In a blind alley use a
// shorter, higher boom to look down past the obstruction without flipping yaw.
export function frameKeep(
  eye: Vector3,
  look: Vector3,
  player: Vector3Like,
  floor: number,
) {
  const { x, z } = player;
  const dx = eye.x - x;
  const dz = eye.z - z;
  const length = Math.max(0.001, Math.hypot(dx, dz));
  // Duck under the return arch on the walk from the spawn to the gate.
  const gate = near(floor - 12, .5, 3) * smoothstep(z, 18, 24) * (1 - smoothstep(z, 41, 51));
  const passage = near(x, 1.2, 3.3) * gate * near(dx / length, .2, .65);
  let low = Math.max(passage, 1 - smoothstep(floor, 6, 11));
  let roof = 0;
  let over = gate * (1 - near(x, 1.4, 3.4)) * near(x, 31, 36)
    * (1 - smoothstep(z, 30, 34)) * smoothstep(dz / length, .25, .85);
  for (const bay of bays) {
    const side = x - bay.x;
    const front = (z - bay.z) * bay.face;
    if (Math.abs(floor - bay.y) > 2 || Math.abs(side) > 18 || Math.abs(front) > 18) continue;
    const level = near(floor - bay.y, .5, 2);
    // A touch orbit can put a whole roof between the camera and the player
    // before reaching the door. Shorten the boom as it crosses that roof.
    const along = -(side * dx + (z - bay.z) * dz) / length;
    const across = (side * dz - (z - bay.z) * dx) / length;
    const behind = smoothstep(along, 1, 4) * near(along, 5, 16) * near(across, 3.2, 6);
    const weight = near(side, 2.8, 6) * near(front, 3.6, 9.5) * level;
    const open = smoothstep(bay.face * dz / length, .5, .93) * smoothstep(front, -3, -1.3);
    low = Math.max(low, weight * open);
    roof = Math.max(roof, behind * level);
    over = Math.max(over, weight * (1 - open));
  }
  // At the gate the two round towers overlap the back corners of the galleries.
  const byTower = near(Math.abs(x) - 10.4, 2, 5) * near(z - 34, 4.5, 8) * near(floor - 12, .5, 2);
  const clearance = lerp(length - 4.5 * low, 6.5, roof);
  let distance = lerp(clearance, 2.3 - 1.67 * byTower, over);
  let height = lerp(eye.y - floor - 6.6 * low * (1 - roof), 11.5, over);
  // Looking back up the canal flight, pass below the gate tower (base
  // 11.5), then draw the camera through its south edge before rising.
  const reverse = near(x - 12, 3, 5) * smoothstep(-dz / length, .1, .55) * smoothstep(z, 34, 40);
  if (reverse > 0) {
    const outside = z - 38.4;
    const limit = Math.max(7.6, outside) / (-dz / length);
    distance = lerp(distance, Math.min(distance, limit), reverse * smoothstep(z, 36, 46));
    const below = (1 - smoothstep(outside, 7.6, 14)) * (1 - smoothstep(floor, 10.5, 12));
    height = lerp(height, Math.min(height, 10.65 - floor), reverse * below);
    look.y += 1.55 * reverse * below * smoothstep(floor, 6, 10);
  }
  eye.set(x + distance * dx / length, floor + height, z + distance * dz / length);
  clearSteps(eye, player, floor);
  look.y += .7 * low * (1 - over);
}

// Stop at the inside face of each doorway, even when the view through it is clear.
// The nave is open to the ship and the awnings, but its camera stays under the vault.
const interiors = [
  ...bays.map(({ x, y, z, face }) => ({ x, y, z, face, halfX: 2.5, halfZ: 2.4 })),
  { x: (32 + naveWall) / 2, y: 32, z: -21, halfX: (naveWall - 32) / 2, halfZ: 8.5, face: 0 },
];

function wallDistance(offset: number, direction: number, half: number) {
  if (Math.abs(direction) < .0001) return Infinity;
  return (half - Math.sign(direction) * offset) / Math.abs(direction);
}

// Apply after follow smoothing. A damped eye can otherwise trail the player
// through a wall on entry, or sweep through a corner during a touch orbit.
export function clearKeepCamera(eye: Vector3, look: Vector3, player: Vector3Like, floor: number, yaw: number) {
  const { x, z } = player;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  for (const room of interiors) {
    const ox = x - room.x, oz = z - room.z;
    if (Math.abs(floor - room.y) > 1) continue;
    const outside = Math.max(Math.abs(ox) - room.halfX, Math.abs(oz) - room.halfZ);
    // Ease into the interior framing before the player crosses the threshold.
    // Passing a window or the back of a room must not trigger the transition.
    if (outside > 0 && room.face && (oz * room.face < room.halfZ || Math.abs(ox) > 1.5)) continue;
    const blend = 1 - smoothstep(outside, 0, room.face ? 2.5 : 4);
    if (!blend) continue;
    const distance = Math.max(.03, Math.min(15,
      wallDistance(ox, sin, room.halfX), wallDistance(oz, cos, room.halfZ),
    ) - .18);
    const height = room.face ? 4.1 : Math.min(9, 4.5 + .3 * distance);
    eye.set(lerp(eye.x, x + sin * distance, blend), lerp(eye.y, room.y + height, blend),
      lerp(eye.z, z + cos * distance, blend));
    look.set(lerp(look.x, x - .1 * sin, blend), lerp(look.y, floor + 1.15, blend),
      lerp(look.z, z - .1 * cos, blend));
    break;
  }

  // Sweep a small sphere along the boom using the terrain grid. A short
  // horizontal reach near a wall leaves room to lift the eye above the head.
  const focus = floor + 1.3;
  const dx = eye.x - x, dy = eye.y - focus, dz = eye.z - z;
  const length = Math.hypot(dx, dy, dz);
  const radius = .22;
  const steps = Math.ceil(length / radius);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!blocked(x + dx * t, focus + dy * t, z + dz * t, radius)) continue;
    const reach = (i - 1) / steps;
    eye.set(x + dx * reach, focus + dy * reach, z + dz * reach);
    const lift = near(Math.hypot(dx, dz) * reach, 1, 6);
    const top = lerp(eye.y, Math.max(eye.y, floor + 6), lift);
    while (eye.y < top) {
      const y = Math.min(top, eye.y + radius);
      if (blocked(eye.x, y, eye.z, radius)) break;
      eye.y = y;
    }
    look.set(lerp(look.x, x - .1 * sin, lift), lerp(look.y, focus, lift), lerp(look.z, z - .1 * cos, lift));
    break;
  }
}

// Widen the lens only at close range. A portrait screen needs enough horizontal
// space for both shoulders when the camera is up against the ceiling.
export function keepZoom(eye: Vector3Like, player: Vector3Like, floor: number, aspect: number) {
  const range = Math.hypot(eye.x - player.x, eye.y - floor - 1.3, eye.z - player.z);
  return MathUtils.clamp(range * Math.min(.135, .19 * aspect), .24, 1);
}
