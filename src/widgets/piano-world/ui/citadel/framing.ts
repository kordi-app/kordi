import { MathUtils, type Vector3, type Vector3Like } from "three";
import { bays, chambers, flights } from "../../engine/citadel";
import { terrainCameraBlocked, type Terrain } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { keepScenery } from "./scenery";

function blocked(scenery: Terrain | undefined, x: number, y: number, z: number, radius: number) {
  return (
    terrainCameraBlocked(TERRAINS.citadel, x, y, z, radius) ||
    (scenery && terrainCameraBlocked(scenery, x, y, z, radius))
  );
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
    const x = player.x - start.x,
      z = player.z - start.z;
    const along = x * dx + z * dz;
    if (along >= length || along + uphill <= 0) continue;
    const path = near(x * dz - z * dx, span / 2, span / 2 + 2);
    if (!path) continue;
    const base = start.top + grade * Math.max(0, along);
    const atEye = start.top + grade * Math.min(length + 4, along + uphill);
    const influence =
      path * near(floor - base, 0.4, 1.5) * smoothstep(along, -10, -5) * smoothstep(length - along, 0, 4);
    eye.y += Math.max(0, atEye + 3.4 - eye.y) * influence;
  }
}

// The watercourse is lower than the ceiling of the gallery above it.
export function frameKeep(eye: Vector3, look: Vector3, player: Vector3Like, floor: number) {
  const low = 1 - smoothstep(floor, 6, 12);
  eye.x = lerp(eye.x, player.x, 0.46 * low);
  eye.z = lerp(eye.z, player.z, 0.46 * low);
  eye.y = lerp(eye.y, floor + 4, low);
  look.y += 0.7 * low;
  clearSteps(eye, player, floor);
  // Looking out from the broken bow or standing beside the lower mast
  // reveals the opposite floor. The main walking lanes keep their pitch.
  const { x, z } = player;
  const deck = near(floor - 32, 0.2, 1) * near(x + 11, 0.65, 2) * smoothstep(-z, 11.6, 13.6);
  if (deck) {
    eye.x = lerp(eye.x, x + (eye.x - x) * 0.05, deck);
    eye.z = lerp(eye.z, z + (eye.z - z) * 0.05 - 2.8, deck);
    eye.y += 3 * deck;
    look.z -= 1.22 * deck;
  }
  const below = near(floor - 6, 0.1, 1) * near(x + 10.5, 0.6, 1.5) * near(z + 16.4, 0.25, 1.6);
  if (below) {
    eye.x = lerp(eye.x, x + (eye.x - x) * 0.32, below);
    eye.z = lerp(eye.z, z + (eye.z - z) * 0.32, below);
    eye.y = lerp(eye.y, floor + 0.55, below);
    look.y = lerp(look.y, floor + 3.72, below);
  }
}

// The camera stays on the inside even at an open window. A chamber can
// contain several storeys, including the stairs between them.
const interiors = [
  ...bays.map(({ x, y, z, face }) => ({ x, y, z, face, halfX: 2.5, halfZ: 2.4, ceiling: y + 4.5 })),
  ...chambers.map(({ x1, x2, z1, z2, y, ceiling }) => ({
    x: (x1 + x2) / 2,
    z: (z1 + z2) / 2,
    y,
    ceiling,
    face: 0,
    halfX: (x2 - x1) / 2 - 0.3,
    halfZ: (z2 - z1) / 2 - 0.3,
  })),
];

function wallDistance(offset: number, direction: number, half: number) {
  if (Math.abs(direction) < 0.0001) return Infinity;
  return (half - Math.sign(direction) * offset) / Math.abs(direction);
}

// Apply after follow smoothing. A damped eye can otherwise trail the player
// through a wall on entry, or sweep through a corner during a touch orbit.
export function clearKeepCamera(eye: Vector3, look: Vector3, player: Vector3Like, floor: number, yaw: number) {
  const { x, z } = player;
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  for (const room of interiors) {
    const ox = x - room.x,
      oz = z - room.z;
    if (floor < room.y - 0.4 || floor + 1.9 > room.ceiling) continue;
    const outside = Math.max(Math.abs(ox) - room.halfX, Math.abs(oz) - room.halfZ);
    // Ease into the interior framing before the player crosses the threshold.
    // Passing a window or the back of a room must not trigger the transition.
    if (outside > 0 && room.face && (oz * room.face < room.halfZ || Math.abs(ox) > 1.5)) continue;
    const blend = 1 - smoothstep(outside, 0, room.face ? 2.5 : 2);
    if (!blend) continue;
    const distance = Math.max(
      0.03,
      Math.min(15, wallDistance(ox, sin, room.halfX), wallDistance(oz, cos, room.halfZ)) - 0.68,
    );
    const height = room.face ? room.y + 4.1 : Math.min(room.ceiling - 0.5, floor + 4.5 + 0.3 * distance);
    // Offset a wall-parallel sightline past the carved window jamb.
    const ex =
      !room.face && Math.abs(sin) < 0.4
        ? room.x + MathUtils.clamp(ox + sin * distance, 1.35 - room.halfX, room.halfX - 1.35)
        : x + sin * distance;
    const ez =
      !room.face && Math.abs(cos) < 0.4
        ? room.z + MathUtils.clamp(oz + cos * distance, 1.35 - room.halfZ, room.halfZ - 1.35)
        : z + cos * distance;
    eye.set(lerp(eye.x, ex, blend), lerp(eye.y, height, blend), lerp(eye.z, ez, blend));
    look.set(lerp(look.x, x - 0.1 * sin, blend), lerp(look.y, floor + 1.15, blend), lerp(look.z, z - 0.1 * cos, blend));
    break;
  }

  // A view grazing the roof can see the head while the eave hides the body.
  // Keep the eye in front of the arcade until the player enters its doorway.
  for (const bay of bays) {
    const front = (z - bay.z) * bay.face;
    const dz = (eye.z - z) * bay.face;
    if (Math.abs(floor - bay.y) > 1.5 || front <= 3 || front > 19 || dz >= 0) continue;
    const t = Math.max(0.02, (front - 4.25) / -dz);
    if (t >= 1 || Math.abs(x + (eye.x - x) * t - bay.x) > 3.9) continue;
    eye.x = lerp(x, eye.x, t);
    eye.z = lerp(z, eye.z, t);
    eye.y = Math.min(eye.y, floor + 5 + t * 5);
    look.set(x - 0.1 * sin, floor + 1.1, z - 0.1 * cos);
  }

  // Sweep a small sphere along the boom using the terrain grid. A short
  // horizontal reach near a wall leaves room to lift the eye above the head.
  const scenery = keepScenery(player);
  const focus = floor + 1.3;
  const radius = 0.22;
  // Raising the eye in a corner can cross a second arch. Recheck the
  // diagonal after lifting, without starting a second lift.
  for (let pass = 0; pass < 2; pass++) {
    const dx = eye.x - x,
      dy = eye.y - focus,
      dz = eye.z - z;
    const length = Math.hypot(dx, dy, dz);
    const steps = Math.ceil(length / radius);
    let hit = 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (blocked(scenery, x + dx * t, focus + dy * t, z + dz * t, radius)) {
        hit = i;
        break;
      }
    }
    if (!hit) return;
    // Leave room for the projection of the eaves, keystones and near plane.
    const reach = Math.max(0, (hit - 1) / steps - 0.85 / length);
    if (pass && length * reach < 1.65) {
      // A second obstruction sits too close to fit the camera between it
      // and the avatar. Stay over the clear footprint below the overhang.
      let height = focus;
      while (height < floor + 4.3 && !blocked(scenery, x, height + radius, z, radius)) height += radius;
      if (height > floor + 2.5) {
        eye.set(x + 0.04 * sin, height, z + 0.04 * cos);
        look.set(x, focus, z);
      }
      return;
    }
    eye.set(x + dx * reach, focus + dy * reach, z + dz * reach);
    const lift = near(Math.hypot(dx, dz) * reach, 1, 6);
    look.set(lerp(look.x, x - 0.1 * sin, lift), lerp(look.y, focus, lift), lerp(look.z, z - 0.1 * cos, lift));
    if (pass || !lift) return;
    const top = lerp(eye.y, Math.max(eye.y, floor + 6), lift);
    while (eye.y < top) {
      const y = Math.min(top, eye.y + radius);
      // Trim near the player's shoulders must not pin the eye inside the head.
      if (blocked(y < floor + 2.85 ? undefined : scenery, eye.x, y, eye.z, radius)) break;
      eye.y = y;
    }
  }
}

// Widen the lens only at close range. A portrait screen needs enough horizontal
// space for both shoulders when the camera is up against the ceiling.
export function keepZoom(eye: Vector3Like, player: Vector3Like, floor: number, aspect: number) {
  const range = Math.hypot(eye.x - player.x, eye.y - floor - 1.3, eye.z - player.z);
  return MathUtils.clamp(range * Math.min(0.096, 0.155 * aspect), 0.205, 1);
}
