/** Local coordinates relative to the approach heading. The hook stays at the origin. */
export function feedingPose(motion: string | undefined, wait: number, contact: number) {
  const arc = Math.sin(Math.PI * wait);
  switch (motion) {
    case "circle": {
      const angle = 2 * Math.PI * wait;
      return { side: .43 * (1 - Math.cos(angle)), forward: .43 * Math.sin(angle), turn: angle };
    }
    case "glide":
      return { side: .55 * arc, forward: .25 * Math.sin(2 * Math.PI * wait), turn: Math.PI * arc };
    case "inspect":
      return { side: .47 * arc, forward: -.22 * arc, turn: -.8 * arc };
    case "drag":
      return { side: .14 * contact, forward: -.08 * contact, turn: .4 * contact };
    case "peck":
      return { side: 0, forward: -.18 * arc * (1 - contact), turn: 0 };
    case "sink":
      return { side: 0, forward: -.09 * arc * (1 - contact), turn: 0 };
    default:
      return { side: 0, forward: 0, turn: 0 };
  }
}

function easeUnit(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Rendered body scale, shared by cruising, feeding and escape.
export const LONG_BODY_SIZE = 1.65;

/** Turn into the escape before accelerating away from the hook. */
export function escapeTurn(elapsedMs: number, size = 1, longBody = true) {
  // Long swimmers carry the rest of the bend beyond the visible fade.
  const extra = longBody ? 360 * Math.max(0, size - LONG_BODY_SIZE) : 0;
  const duration = 270 + 105 * Math.max(0, size - 1) + extra;
  return Math.PI * .77 * easeUnit(elapsedMs / duration);
}

/** Anticipate the bend while staying on the server's two safe route segments. */
export function routeHeading(incoming: number, outgoing: number, progress: number, corner: number) {
  const span = Math.min(.15, corner, 1 - corner);
  if (span <= 0) return corner <= 0 ? outgoing : incoming;
  const delta = outgoing - incoming;
  return incoming + Math.atan2(Math.sin(delta), Math.cos(delta)) * easeUnit(.5 + (progress - corner) / (2 * span));
}

/** Integrate forward strokes instead of sweeping the whole escape distance around the bait. */
export function escapeOffset(heading: number, elapsed: number, size: number, longBody = true) {
  const duration = Math.min(1150, Math.max(0, elapsed));
  let x = 0, z = 0, prior = 0;
  for (let t = 0; t < duration; t += 40) {
    const end = Math.min(t + 40, duration);
    const angle = heading + escapeTurn((t + end) * .5, size, longBody);
    const u = end / 1150;
    const distance = 1.85 * (.52 * u + .48 * easeUnit(u));
    x += Math.sin(angle) * (distance - prior);
    z += Math.cos(angle) * (distance - prior);
    prior = distance;
  }
  return { x, z };
}
