type Dimensions = { x: number; y: number; z: number };
type SwimPath = { phase: number; speed: number; x: number; z: number; floor: number; depth: number; centre: number };
export type SwimPose = { x: number; y: number; z: number; yaw: number | null; pitch: number; roll: number };

export const AQUARIUM_SWIM_BOUNDS = { x: 1.02, z: .80, floor: .78, surface: 2.09 } as const;

export function aquariumSwimPath(id: string, size: Dimensions): SwimPath {
  let seed = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 0x01000193);
  const n = (seed >>> 0) / 4294967296;
  const horizontal = Math.hypot(size.x, size.z) / 2 + size.y * .05;
  const vertical = size.y / 2 + horizontal * .10;
  const b = AQUARIUM_SWIM_BOUNDS;
  return {
    phase: n * Math.PI * 2,
    speed: .34 + n * .28,
    x: Math.max(0, b.x - horizontal),
    z: Math.max(0, b.z - horizontal),
    floor: b.floor + vertical,
    depth: Math.max(0, b.surface - b.floor - 2 * vertical),
    centre: .36 + (n * 7 % 1) * .27,
  };
}

/** Each fish has its own route, depth and speed changes; no shared loop or per-frame allocations. */
export function sampleAquariumSwim(path: SwimPath, time: number, out: SwimPose) {
  const h = time * path.speed;
  const t = h + path.phase + .44 * Math.sin(h * .91 + path.phase) + .26 * Math.sin(h * 1.57);
  const a = t * .62 + path.phase * 1.7, b = t * 1.37;
  const c = t * .83 + path.phase * .7, d = t * 1.61;
  out.x = path.x * (.62 * Math.sin(t) + .22 * Math.cos(a) + .16 * Math.sin(b));
  out.z = path.z * (.57 * Math.cos(c) + .28 * Math.sin(d) + .15 * Math.cos(a));
  out.y = path.floor + path.depth * (path.centre + .18 * Math.sin(t * .67 + path.phase) + .11 * Math.cos(t * 1.19));
  const dx = path.x * (.62 * Math.cos(t) - .22 * .62 * Math.sin(a) + .16 * 1.37 * Math.cos(b));
  const dz = path.z * (-.57 * .83 * Math.sin(c) + .28 * 1.61 * Math.cos(d) - .15 * .62 * Math.sin(a));
  out.yaw = dx * dx + dz * dz > .0004 ? Math.atan2(-dz, dx) : null;
  out.pitch = .034 * Math.sin(t * 1.42);
  out.roll = .049 * Math.cos(t * 1.13);
}
