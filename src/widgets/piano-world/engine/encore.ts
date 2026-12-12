import type { CourseDef, Platform } from "./course";
import { COURSE_BOUNDS, COURSE_CLIMBS, COURSE_START, FIRST_STEP_Y } from "./course-contract";
import { WORLD_CONTRACT } from "./world-contract";

export type Encore = "lagoon" | "clockwork" | "symphony";
export const islands = WORLD_CONTRACT.course.courses.symphony.islands;
type Point = [number, number];
type Action = Platform["behavior"];

// Cross the channels on drifting rafts. A raft moves along the gap,
// so the rider must board at one end of its stroke and leave at the other.
const lagoon: [number, number, Action?][] = [
  [-5.1, .35], [-4.4,-1.35,"crumble"], [-2.6,-2.6], [1,-2.6,"slide"],
  [4.6,-2.6], [6.6,-3.5,"lift"], [8.5,-2.3,"crumble"], [9.6,-.4,"bounce"],
  [8.2,2.7], [6,2.9,"crumble"], [4,1.5,"crumble"], [2,2.8],
  [-1.8,2.8,"slide"], [-5.6,2.8], [-7.4,1.4,"lift"], [-9,0,"crumble"],
  [-8.3,-2.3], [-6.4,-3.6,"bounce"], [-3,-2.9], [.9,-2.9,"slide"],
  [4.8,-2.9], [6.7,-1.5,"crumble"], [7.9,.5,"crumble"], [6.9,2.6,"lift"],
  [4.8,3.2], [2.8,2.2,"crumble"], [2.1,.1,"bounce"], [5.2,-2],
  [3.7,-3.7], [-.15,-3.7,"slide"], [-4,-3.7], [-4.55,-1.45,"crumble"],
];

// Four constellations and the final comet trail. The larger stars coincide
// with the checkpoint positions verified by the server.
const chart: Point[] = [
  [-6,0],[-4.3,-1.4],[-2.4,-2.6],[-.5,-1.4],[1, .4],[2.7,2.2],[4.5,3.2],[6.5,2.7],
  [8,1],[10,.1],[10.5,-2],[9,-3.7],[7,-2.7],[5.3,-1.3],[3.4,-2.7],[1.9,-3.9],
  [0,-4],[-1.9,-2.7],[-3.7,-1.4],[-5.5,-2.8],[-7.4,-3.9],[-9.4,-3.1],[-10.7,-1.4],[-10,.6],
  [-8,1],[-6.7,2.9],[-4.6,3.3],[-3,1.8],[-3.8,-.3],[-2.3,-2],[-.3,-1.8],[.8,.1],
  [0,2],[1.9,3.2],[4,2.4],[4.7,.3],[3.3,-1.4],[4.9,-3],[7,-3.6],[8.9,-2.6],
];

// A wave lights each next star shortly before a full jump can reach it.
// Permanent anchor stars split the trail into runs of four, then eight.
export const STAR_STEP = .77;
export const STAR_CYCLE = STAR_STEP * 8;

export function starWindow(i: number, t: number) {
  const age = ((t - i * STAR_STEP) % STAR_CYCLE + STAR_CYCLE) % STAR_CYCLE;
  return (i > 32 ? 2.65 : 3.3) - age;
}

export function starPreview(i: number, t: number) {
  return ((i * STAR_STEP - t) % STAR_CYCLE + STAR_CYCLE) % STAR_CYCLE < 1;
}

export function anchorStar(i: number) {
  return i <= 32 ? i % 4 === 0 : i === 40;
}

export function encore(id: Encore): CourseDef {
  const platforms: Platform[] = [];
  const { steps, rise } = COURSE_CLIMBS[id];
  const add = (i: number, [x,z]: Point, width: number, behavior?: Action, part?: number) => {
    platforms.push({ x, z, y: FIRST_STEP_Y + i * rise, width, depth: width,
      midi: 48 + Math.floor(i / 7) * 7 + [0,2,4,5,7,9,11][i % 7],
      kind: part !== undefined || width > 1.7 || (id === "clockwork" && i % 12 === 0) ? "rest" : i % 3 === 1 ? "black" : "white",
      behavior, part });
  };
  for (let i = 0; i < steps; i++) {
    if (id === "lagoon") {
      const [x,z,action] = lagoon[i];
      add(i, [x,z], i % 8 === 0 ? 1.8 : action === "slide" ? 1.26 : action === "crumble" ? .96 : 1.12, action);
    } else if (id === "clockwork") {
      const lap = Math.floor(i / 12), k = i % 12;
      const left = [-6, 9, -9][lap], right = [9, -9, 6][lap];
      const x = left + (right - left) * k / 12;
      const bend = k === 11 ? 1.6 : k === 1 && lap ? -1.6 : 0;
      // The outside gears move in alternating directions. The inside line
      // collapses after contact and has a missing tooth after the spring.
      const fork = k >= 2 && k <= 9;
      const arc = fork ? Math.sin((k-1) * Math.PI / 9) : 0;
      const gear = fork && k !== 2 && k !== 9;
      add(i, [x, bend - 3.12 * arc], k === 0 ? 1.78 : gear ? 1.02 : 1.12,
        gear ? "slide" : k === 11 && lap < 2 ? "lift" : undefined);
      if (fork && k !== 5) add(i, [x, (lap && k === 2 ? .05 : 3.24 * arc)], .86, k === 4 ? "bounce" : "crumble");
    } else {
      const part = i && i % 8 === 0 ? i / 8 - 1 : undefined;
      add(i, chart[i], part !== undefined ? 2.1 : anchorStar(i) ? 1.8 : i > 32 ? .98 : 1.12,
        undefined, part);
    }
  }
  const summit = WORLD_CONTRACT.course.courses[id].summit;
  const goalIndex = platforms.length;
  platforms.push({ ...summit, width: 6, depth: 4.6, y: FIRST_STEP_Y + steps * rise, kind: "goal", midi: 96 });
  return { id, platforms, goalIndex, bounds: COURSE_BOUNDS, start: COURSE_START };
}
