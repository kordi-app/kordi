import { expect, it } from "vitest";
import type { KordiMotion } from "@/entities/character";
import { BOUNCE_BOOST, COURSES, courseRuntime, depthOffset, isSolid, slideOffset, tickCourse, topOf, type CourseDef } from "./course";
import { islands } from "./encore";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { groundAt, idleInput, JUMP_SPEED } from "./physics";
import { REGIONS } from "./regions";

it("keeps the rainbow bridge closed until all four instrument landings", () => {
  const c = COURSES.symphony;
  tickCourse(c,0);
  expect(c.platforms.filter(p => p.part !== undefined).map(({x,y,z}) => ({x,y: Number(y.toFixed(2)),z}))).toEqual(islands);
  for (let n=0;n<=4;n++) {
    courseRuntime.voices = n;
    for (let i=33;i<c.goalIndex;i++) expect(isSolid(c,i)).toBe(n===4);
  }
  courseRuntime.voices = 0;
});

// Exercise the production physics at 60 Hz for each individual jump. Try
// several takeoff points and phases so lifts and moving targets can line up.
function canJump(course: CourseDef, from: number, to: number) {
  const a = course.platforms[from], b = course.platforms[to];
  const env = { course, island: null, bounds: course.bounds, players: [], props: [] };
  const motion = { land: 0 } as KordiMotion;
  const keys = idleInput();
  for (const time of [0,1,2,3,4,5,6,7]) {
    tickCourse(course,time);
    courseRuntime.voices = 4;
    const dx = b.x + slideOffset(course,to,time+.55) - a.x - slideOffset(course,from);
    const dz = b.z+depthOffset(course,to,time+.55)-a.z-depthOffset(course,from);
    const angle = Math.atan2(dx,dz);
    for (const start of [0,.32,.55]) for (const speed of [.72,1,.48]) {
      tickCourse(course,time);
      const pos = {
        x: a.x + slideOffset(course,from) + Math.sin(angle)*start,
        y: topOf(course,from),
        z: a.z + depthOffset(course,from) + Math.cos(angle)*start,
        set(x: number, y: number, z: number) { Object.assign(this, {x,y,z}); },
      };
      const s = createPlayerSim(pos);
      const bounce = a.behavior === "bounce";
      if (bounce) { s.airborne = s.springing = true; s.vy = JUMP_SPEED*BOUNCE_BOOST; }
      for (let i=0;i<82;i++) {
        tickCourse(course,time+i/60);
        const x = b.x + slideOffset(course,to) - pos.x - s.vx*.13;
        const z = b.z+depthOffset(course,to)-pos.z - s.vz*.13;
        const factor = speed / Math.max(.55,Math.hypot(x,z));
        keys.stickX = x * factor;
        keys.stickZ = z * factor;
        walk(s,keys,1/60,env,motion);
        const ground = groundAt(REGIONS[course.id],pos.x,pos.z,pos.y);
        if (jumpAndFall(s,motion,1/60,ground,{ pressed: i===0 && !bounce, held:true, buffer:.12 },env)) {
          if (ground.platform === to) return true;
          break;
        }
      }
    }
  }
  return false;
}

it.each(["lagoon","clockwork","symphony"] as const)("%s has a traversable main route", id => {
  const c = COURSES[id];
  const route = c.platforms.map((_,i)=>i).filter(i=>id!=="clockwork" || !["crumble","bounce"].includes(c.platforms[i].behavior ?? ""));
  const missed = route.slice(1).filter((to,i)=>!canJump(c,route[i],to));
  expect(missed).toEqual([]);
});

it("allows all three clock shortcuts, including the double step after the spring", () => {
  const c = COURSES.clockwork;
  const route = c.platforms.map((_,i)=>i).filter(i=>{
    const k = Math.round((c.platforms[i].y-.8)/.8)%12;
    return k<2 || k>9 || ["crumble","bounce"].includes(c.platforms[i].behavior ?? "");
  });
  expect(route.slice(1).filter((to,i)=>!canJump(c,route[i],to))).toEqual([]);
});
