import { onHallWalkableShore, sharedFishingEdge } from "./hall-shore";
import { advanceLanding, landingImpulse } from "./landing";
import type { KordiMotion } from "@/entities/character";
import {
  BOUNCE_BOOST,
  courseBlocked,
  courseCeiling,
  courseDepenetrate,
  type CourseDef,
} from "./course";
import {
  AIR_ACCEL,
  BODY_RADIUS,
  COYOTE_TIME,
  FALL_THRESHOLD,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_CUT_GRAVITY,
  JUMP_SPEED,
  SPEED,
  RUN_SPEED,
  approach,
  lerpAngle,
  resolveCircles,
  type CircleCollider,
  type Ground,
  type InputState,
} from "./physics";
import { terrainBlocked, terrainCeiling, terrainDepenetrate, type Solid, type Terrain } from "./terrain";

/**
 * A mutable 3-vector. A three.js Vector3 satisfies it, so the scene can hand in
 * the very vector its camera and model follow while this module stays free of three.
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
  set(x: number, y: number, z: number): unknown;
}

// Same formulas as three's MathUtils.clamp / lerp, so results are bit-identical.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (x: number, y: number, t: number) => (1 - t) * x + t * y;

/**
 * Your Kordi's movement, one frame at a time: walking with momentum, solid
 * steps and terrain, props and other players, body language, and jumping /
 * falling / landing. Plain functions over a mutable state object — the
 * scene's frame loop calls them in order and handles what they report
 * (sounds, effects, events).
 */

export interface PlayerSim {
  /** live position, shared with renderers that follow the player */
  pos: Vec3;
  heading: number;
  vx: number;
  vz: number;
  vy: number;
  airborne: boolean;
  /** in the air because of a jump (not a fall) — no coyote jump then */
  jumped: boolean;
  /** launched by a spring, trampoline or drum: ignores the early-release cut */
  springing: boolean;
  /** drifting down slowly (stepped off the sky island) until the next landing */
  drifting: boolean;
  sinceGrounded: number;
  jumpBuffer: number;
  lastForward: number;
  bumpCooldown: number;
  landingVelocity: number;
  midi: number | null;
  /** course platform underfoot */
  platform: number | null;
  /** island terrain underfoot (ISLAND_TERRAIN.solids index) */
  solid: number | null;
  /** height of the last ground stood on: the camera follows this, not jumps */
  restY: number;
}

export const createPlayerSim = (pos: Vec3): PlayerSim => ({
  pos,
  heading: 0,
  vx: 0,
  vz: 0,
  vy: 0,
  airborne: false,
  jumped: false,
  springing: false,
  drifting: false,
  sinceGrounded: 0,
  jumpBuffer: 0,
  lastForward: 0,
  bumpCooldown: 0,
  landingVelocity: 0,
  midi: null,
  platform: null,
  solid: null,
  restY: 0,
});

/** Put the player down at a spot, standing still (arrivals, warps). */
export function placePlayer(s: PlayerSim, x: number, y: number, z: number) {
  s.pos.set(x, y, z);
  s.heading = 0; // face the camera on arrival
  s.vx = s.vz = s.vy = 0;
  s.landingVelocity = 0;
  s.airborne = s.jumped = s.springing = s.drifting = false;
  s.platform = null;
  s.midi = null;
  s.solid = null;
  s.restY = y;
}

/** What the player walks among this frame. */
export interface WalkEnv {
  /** The Hall uses its rounded coastline and the two wooden pier extensions. */
  hallShore?: boolean;
  bounds: { x: number; zMin: number; zMax: number };
  course: CourseDef | null;
  island: Terrain | null;
  /** props you can't walk through (keyboard regions) */
  props: CircleCollider[];
  /** other players nearby, for gentle pushing and bumps */
  players: Iterable<{ x: number; y?: number; z: number }>;
}

/** Total horizontal displacement, consumed by walk only while simulation is active. */
export interface Knockback {
  x: number;
  z: number;
  duration: number;
  remaining: number;
}

/** Walking speed at this stick radius, with the outer travel reserved for running. */
const WALK_THROW = 0.72;

function steerWithStick(s: PlayerSim, x: number, z: number, radius: number, accel: number) {
  const speed = radius <= WALK_THROW
    ? SPEED * radius / WALK_THROW
    : lerp(SPEED, RUN_SPEED, (Math.min(radius, 1) - WALK_THROW) / (1 - WALK_THROW));
  const dx = x / radius * speed - s.vx;
  const dz = z / radius * speed - s.vz;
  // Accelerate along the requested vector so even the first step keeps its angle.
  const change = Math.hypot(dx, dz);
  const fraction = change > accel ? accel / change : 1;
  s.vx += dx * fraction;
  s.vz += dz * fraction;
}

/**
 * Walking: velocity eases toward the input direction (momentum, weaker in the
 * air), then the move is resolved against whatever is solid here. Returns how
 * fast you're going and whether you're steering.
 */
export function walk(s: PlayerSim, keys: InputState, dt: number, env: WalkEnv, m: KordiMotion, viewYaw = 0, knockback?: Knockback) {
  let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let iz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  const digital = ix !== 0 || iz !== 0;
  const stickRadius = digital ? 0 : Math.hypot(keys.stickX, keys.stickZ);
  const steering = digital || stickRadius > 0;
  // Aim from the requested move, independent of momentum, a wall, or a shove.
  const inputHeading = steering ? (digital ? Math.atan2(ix, iz) : Math.atan2(keys.stickX, keys.stickZ)) + viewYaw : null;
  const accel = (s.airborne ? AIR_ACCEL : steering ? GROUND_ACCEL : GROUND_FRICTION) * dt;
  let pushX = 0, pushZ = 0;
  if (knockback && knockback.remaining > 0) {
    // Ease to rest without turning the avatar or playing a backwards walk.
    // Integrate the exact fraction of the shove, even on its last frame.
    s.vx = s.vz = 0;
    const start = knockback.remaining / knockback.duration;
    knockback.remaining = Math.max(0, knockback.remaining - dt);
    const end = knockback.remaining / knockback.duration;
    const fraction = start * start - end * end;
    pushX = knockback.x * fraction;
    pushZ = knockback.z * fraction;
  } else if (stickRadius > 0) {
    const cos = Math.cos(viewYaw), sin = Math.sin(viewYaw);
    steerWithStick(s, keys.stickX * cos + keys.stickZ * sin, keys.stickZ * cos - keys.stickX * sin, stickRadius, accel);
  } else {
    const length = Math.hypot(ix, iz) || 1;
    ix /= length;
    iz /= length;
    const running = keys.runHeld
      || (keys.runDirection === "left" && ix < 0) || (keys.runDirection === "right" && ix > 0)
      || (keys.runDirection === "up" && iz < 0) || (keys.runDirection === "down" && iz > 0);
    // Double-tap detection uses the key direction before camera rotation.
    if (viewYaw) {
      const cos = Math.cos(viewYaw), sin = Math.sin(viewYaw);
      const x = ix * cos + iz * sin;
      iz = iz * cos - ix * sin;
      ix = x;
    }
    const targetSpeed = running ? RUN_SPEED : SPEED;
    s.vx = approach(s.vx, ix * targetSpeed, accel);
    s.vz = approach(s.vz, iz * targetSpeed, accel);
  }

  const { course, island, bounds } = env;
  const previousX = s.pos.x, previousZ = s.pos.z;
  const speed = Math.hypot(s.vx, s.vz);
  const travelHeading = Math.atan2(s.vx, s.vz);
  if (speed > 1e-3 || pushX || pushZ) {
    const nextX = clamp(s.pos.x + s.vx * dt + pushX, -bounds.x, bounds.x);
    const nextZ = clamp(s.pos.z + s.vz * dt + pushZ, bounds.zMin, bounds.zMax);
    // solid steps / terrain: resolve each axis separately so you slide along a side
    const blocked = course
      ? (x: number, z: number) => courseBlocked(course, x, z, s.pos.y)
      : island
        ? (x: number, z: number) => terrainBlocked(island, x, z, s.pos.y)
        : null;
    if ((!blocked || !blocked(nextX, s.pos.z)) && (!env.hallShore || onHallWalkableShore(nextX, s.pos.z, BODY_RADIUS))) s.pos.x = nextX;
    else s.vx = 0;
    if ((!blocked || !blocked(s.pos.x, nextZ)) && (!env.hallShore || onHallWalkableShore(s.pos.x, nextZ, BODY_RADIUS))) s.pos.z = nextZ;
    else s.vz = 0;
  }
  if (island) {
    const out = terrainDepenetrate(island, s.pos.x, s.pos.z, s.pos.y);
    s.pos.x = out.x;
    s.pos.z = out.z;
  }
  if (course) {
    // steps move and appear on their own: if one ended up inside Kordi, step out of it
    const out = courseDepenetrate(course, s.pos.x, s.pos.z, s.pos.y);
    s.pos.x = clamp(out.x, -bounds.x, bounds.x);
    s.pos.z = clamp(out.z, bounds.zMin, bounds.zMax);
  } else {
    pushAround(s, dt, env, m);
  }
  if (env.hallShore && !onHallWalkableShore(s.pos.x, s.pos.z, BODY_RADIUS)) {
    s.pos.x = previousX;
    s.pos.z = previousZ;
  }
  // A held direction at a wall can still have input speed. Ignore tiny contact corrections.
  const moving = Math.hypot(s.pos.x - previousX, s.pos.z - previousZ) > .1 * dt;
  return { speed, steering, inputHeading, travelHeading, moving };
}

/** Reused every frame: the players close enough to push against, and their colliders */
const nearbyPlayers: CircleCollider[] = [];
const playerColliders: CircleCollider[] = [];

/** Props you can't walk through, and a soft push away from other players (with a bump). */
function pushAround(s: PlayerSim, dt: number, env: WalkEnv, m: KordiMotion) {
  const pushed = resolveCircles(s.pos.x, s.pos.z, BODY_RADIUS, env.props);
  nearbyPlayers.length = 0;
  // Guests can cross a crowded fishing aisle without knocking an angler out of their spot.
  const sharingPier = env.hallShore && sharedFishingEdge(pushed.x, pushed.z);
  if (!sharingPier) {
    for (const other of env.players) {
      if (Math.abs((other.y ?? 0) - s.pos.y) < 1.5) {
        const collider = (playerColliders[nearbyPlayers.length] ??= { x: 0, z: 0, radius: BODY_RADIUS });
        collider.x = other.x;
        collider.z = other.z;
        nearbyPlayers.push(collider);
      }
    }
  }
  const shoved = resolveCircles(pushed.x, pushed.z, BODY_RADIUS, nearbyPlayers);
  const soft = 1 - Math.exp(-dt * 10); // soft, not a wall
  s.pos.x = lerp(pushed.x, shoved.x, soft);
  s.pos.z = lerp(pushed.z, shoved.z, soft);
  // Bump: running into someone bounces you back with a little hop. Every
  // client does this for its own player, so both sides of a collision
  // bounce — no server physics needed.
  if (shoved.normal && s.bumpCooldown === 0) {
    const closing = -(s.vx * shoved.normal.x + s.vz * shoved.normal.z);
    if (closing > 1) {
      const kick = closing * 1.4 + 1.5;
      s.vx += shoved.normal.x * kick;
      s.vz += shoved.normal.z * kick;
      if (!s.airborne) {
        s.airborne = true;
        s.jumped = true;
        s.vy = 3.2;
      }
      m.land = 0.5;
      s.landingVelocity = 0;
      s.bumpCooldown = 0.4;
    }
  }
  s.bumpCooldown = Math.max(0, s.bumpCooldown - dt);
  if (pushed.normal) {
    // stop pushing into the prop, keep sliding along it
    const into = s.vx * pushed.normal.x + s.vz * pushed.normal.z;
    if (into < 0) {
      s.vx -= into * pushed.normal.x;
      s.vz -= into * pushed.normal.z;
    }
  }
}

/** Turn toward where you're going; lean into acceleration, bank into turns, walk cycle. */
export function bodyLanguage(s: PlayerSim, m: KordiMotion, dt: number, speed: number, travelHeading: number) {
  const previousHeading = s.heading;
  if (speed > 0.3) {
    s.heading = lerpAngle(s.heading, travelHeading, 1 - Math.exp(-dt * 12));
  }
  const forwardSpeed = s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading);
  const forwardAccel = (forwardSpeed - s.lastForward) / Math.max(dt, 1e-3);
  s.lastForward = forwardSpeed;
  const turnRate = lerpAngle(0, s.heading - previousHeading, 1) / Math.max(dt, 1e-3);
  const ease = 1 - Math.exp(-dt * 8);
  m.lean = lerp(m.lean, clamp(forwardAccel / 20, -1, 1), ease);
  m.bank = lerp(m.bank, clamp((turnRate * speed) / 25, -1, 1), ease);
  stepGait(m, dt, speed);
}

/** Actual ground speed drives the same stride for the player and network visitors. */
export function stepGait(m: KordiMotion, dt: number, speed: number) {
  m.amount = Math.min(RUN_SPEED / SPEED, lerp(m.amount, speed / SPEED, 1 - Math.exp(-dt * 10)));
  m.phase += dt * 11 * m.amount;
}

/** A landing this frame: how hard, and what on (island terrain, for drums). */
export interface Landing {
  impact: number;
  solid: Solid | null;
  /** the end of a slow drift down (see {@link Drift}) */
  drifted: boolean;
}

/**
 * A slow, floaty descent instead of a drop: a fall that starts high enough,
 * over enough air, eases to `speed` and stays there until you land.
 */
export interface Drift {
  /** only a fall from above this height drifts */
  above: number;
  /** …with at least this much air underneath */
  drop: number;
  /**
   * …once you've fallen this far below where you last stood. A hop between
   * steps up there never sinks this far (you land on the next one), however
   * far down the ground is in the gap between them.
   */
  fallen: number;
  /** falling speed while drifting, units per second */
  speed: number;
}

/**
 * Jumping, falling and landing against `ground`. Forgiving jumps: a buffered
 * press fires on landing, and you get a beat after walking off a ledge.
 * Trampolines and drums launch you back up. Returns the landing, if any.
 */
export function jumpAndFall(
  s: PlayerSim,
  m: KordiMotion,
  dt: number,
  ground: Ground,
  jump: { pressed: boolean; held: boolean; buffer: number },
  env: Pick<WalkEnv, "course" | "island"> & { drift?: Drift | null },
): Landing | null {
  const { course, island, drift = null } = env;
  if (m.land || s.landingVelocity) {
    s.landingVelocity = advanceLanding(m, s.landingVelocity, dt);
    if (m.land < 0.0001 && Math.abs(s.landingVelocity) < 0.001) {
      m.land = 0;
      s.landingVelocity = 0;
    }
  }
  if (jump.pressed) s.jumpBuffer = jump.buffer;
  else s.jumpBuffer = Math.max(0, s.jumpBuffer - dt);
  s.sinceGrounded = s.airborne ? s.sinceGrounded + dt : 0;

  const canJump = !s.airborne || (s.sinceGrounded < COYOTE_TIME && !s.jumped);
  if (s.jumpBuffer > 0 && canJump) {
    s.airborne = true;
    s.jumped = true;
    s.springing = false;
    s.vy = JUMP_SPEED;
    s.jumpBuffer = 0;
  }

  let landing: Landing | null = null;
  if (s.airborne) {
    // let go of jump early and the rise is cut short (springs always go full height)
    const cut = s.vy > 0 && !jump.held && !s.springing ? JUMP_CUT_GRAVITY : 1;
    s.vy -= GRAVITY * cut * dt;
    if (
      drift &&
      !s.drifting &&
      s.vy < 0 &&
      s.pos.y > drift.above &&
      s.pos.y - ground.height > drift.drop &&
      s.restY - s.pos.y > drift.fallen
    ) {
      s.drifting = true;
    }
    if (s.drifting && drift && s.vy < -drift.speed) s.vy = approach(s.vy, -drift.speed, GRAVITY * 2 * dt);
    const nextY = s.pos.y + s.vy * dt;
    const ceiling =
      s.vy <= 0
        ? null
        : course
          ? courseCeiling(course, s.pos.x, s.pos.z, s.pos.y, nextY)
          : island
            ? terrainCeiling(island, s.pos.x, s.pos.z, s.pos.y, nextY)
            : null;
    if (ceiling !== null) {
      s.pos.y = ceiling; // bonk: head hit an underside
      s.vy = 0;
    } else {
      s.pos.y = nextY;
    }
    if (s.vy < 0 && s.pos.y <= ground.height) {
      const impact = -s.vy;
      const drifted = s.drifting;
      s.pos.y = ground.height; // landing re-strikes the key below
      s.airborne = false;
      s.jumped = false;
      s.springing = false;
      s.drifting = false;
      s.vy = 0;
      s.restY = ground.height; // the camera settles here now, not a frame later
      s.landingVelocity = landingImpulse(impact);
      const solid = island && ground.solid !== null ? island.solids[ground.solid] : null;
      landing = { impact, solid, drifted };
      // trampolines (course) and drums (island) fling you back up
      const boost =
        course && ground.platform !== null && course.platforms[ground.platform].behavior === "bounce"
          ? BOUNCE_BOOST
          : (solid?.bounce ?? 0);
      if (boost > 0) {
        s.airborne = true;
        s.jumped = true;
        s.springing = true;
        s.vy = JUMP_SPEED * boost;
      }
    }
  } else if (s.pos.y - ground.height > FALL_THRESHOLD) {
    s.airborne = true; // walked off a ledge (coyote time starts now)
    s.vy = 0;
  } else {
    // Treads already interpolate their surface. Easing again would leave
    // fast runners behind the next riser and repeatedly cancel their speed.
    const stair = island && ground.solid !== null && island.solids[ground.solid]?.stair;
    s.pos.y = stair ? ground.height : lerp(s.pos.y, ground.height, 1 - Math.exp(-dt * 18));
    s.restY = ground.height;
  }
  return landing;
}
