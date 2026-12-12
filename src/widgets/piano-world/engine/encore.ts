import type { CourseDef, Platform } from "./course";
import { COURSE_BOUNDS, COURSE_CLIMBS, COURSE_START, FIRST_STEP_Y } from "./course-contract";
import { WORLD_CONTRACT } from "./world-contract";

export type Encore = "lagoon" | "clockwork" | "symphony";
export const islands = WORLD_CONTRACT.course.courses.symphony.islands;
type Point = [number, number];
type Action = Platform["behavior"];

// Four phrases of eight jumps. A new phrase starts in a different direction.
const score: Point[] = [
  [-6,0],[-4.3,0],[-2.6,.6],[-1,1.6],[.8,2.5],[2.6,2.7],[4.4,2.7],[6.2,2],
  [8,1],[9.8,0],[10,-1.9],[9,-3.6],[7.2,-4],[5.4,-3.2],[3.6,-2.5],[1.8,-3],
  [0,-4],[-1.8,-4],[-3.6,-3.2],[-5.4,-4],[-7.2,-4],[-9,-3.9],[-10,-2.3],[-9.8,-.4],
  [-8,1],[-7,2.9],[-5.1,3],[-3.5,2],[-3.5,0],[-2.4,-1.6],[-.6,-1.7],[.6,0],
  [0,2],[-1.6,3.2],[-3.3,2.5],[-3.5,.6],[-2,-.6],[-.2,-1],[1.6,-1],[3.5,-1],
];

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
      const a = Math.PI + i * Math.PI / 8;
      const action = i % 8 === 3 ? "lift" : i % 8 === 6 ? "bounce" : undefined;
      add(i, [5.1 * Math.cos(a), -.5 + 3.95 * Math.sin(a)], i % 8 ? 1.32 : 1.72, action);
    } else if (id === "clockwork") {
      const lap = Math.floor(i / 12), k = i % 12;
      const left = [-6, 9, -9][lap], right = [9, -9, 6][lap];
      const x = left + (right - left) * k / 12;
      const bend = k === 11 ? 1.6 : k === 1 && lap ? -1.6 : 0;
      // A wide outer arc and a short, disintegrating inner chord.
      const fork = k >= 2 && k <= 9;
      const arc = fork ? Math.sin((k-1) * Math.PI / 9) : 0;
      add(i, [x, bend - 4 * arc], fork ? 1.26 : 1.45, k === 5 || k === 8 ? "slide" : undefined);
      if (fork && k !== 5) add(i, [x, (lap && k === 2 ? .05 : 2.7 * arc)], .98, k === 4 ? "bounce" : "crumble");
    } else {
      const part = i && i % 8 === 0 ? i / 8 - 1 : undefined;
      const action = ([undefined, "lift", "crumble", "bounce"] as const)[Math.floor(i/8)];
      add(i, score[i], part !== undefined ? 2.1 : i > 32 ? 1.45 : 1.26,
        i % 4 === 2 ? action : undefined, part);
    }
  }
  const summit = WORLD_CONTRACT.course.courses[id].summit;
  const goalIndex = platforms.length;
  platforms.push({ ...summit, width: 6, depth: 4.6, y: FIRST_STEP_Y + steps * rise, kind: "goal", midi: 96 });
  return { id, platforms, goalIndex, bounds: COURSE_BOUNDS, start: COURSE_START };
}
