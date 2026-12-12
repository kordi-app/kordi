import { expect, it } from "vitest";
import type { KordiMotion } from "@/entities/character";
import { BOUNCE_BOOST, COURSES, courseRuntime, depthOffset, gearState, isSolid, slideOffset, tickCourse, topOf, type CourseDef } from "./course";
import { islands, STAR_STEP, starPreview } from "./encore";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { groundAt, idleInput, JUMP_SPEED } from "./physics";
import { REGIONS } from "./regions";

it("lights the final trail in sequence only after all four beacons", () => {
  const c = COURSES.symphony;
  tickCourse(c,0);
  expect(c.platforms.filter(p => p.part !== undefined).map(({x,y,z}) => ({x,y: Number(y.toFixed(2)),z}))).toEqual(islands);
  for (let n=0;n<=4;n++) {
    courseRuntime.litStars = n;
    for (let i=33;i<c.goalIndex;i++) {
      tickCourse(c,i*STAR_STEP+.2);
      expect(isSolid(c,i)).toBe(n===4);
      tickCourse(c,i*STAR_STEP+3);
      expect(isSolid(c,i)).toBe(false);
      expect(isSolid(c,32)).toBe(true);
    }
  }
  courseRuntime.litStars = 0;
});

it("previews star positions before they become solid and leaves a timed path to the summit", () => {
  const c = COURSES.symphony;
  tickCourse(c,0);
  courseRuntime.litStars = 4;
  for (let i=33; i<40; i++) {
    tickCourse(c,i*STAR_STEP-.45);
    expect(starPreview(i,courseRuntime.time)).toBe(true);
    expect(isSolid(c,i)).toBe(false);
    tickCourse(c,i*STAR_STEP+.4);
    expect(isSolid(c,i)).toBe(true);
    expect(isSolid(c,i-1)).toBe(true);
  }
  courseRuntime.litStars = 0;
});

it("keeps alternating gears solid through each reversal, after warning the rider", () => {
  const c = COURSES.clockwork;
  const gears = c.platforms.flatMap((p,i) => p.behavior === "slide" ? [i] : []);
  expect(gears).toHaveLength(18);
  for (const chime of [8,16]) {
    tickCourse(c,chime+.2);
    const gone = gears.filter(i => !isSolid(c,i));
    expect(gone).toHaveLength(9);
    for (const i of gone) expect(gearState(c,i,chime-.5)).toBe("warning");
    tickCourse(c,chime+1.1);
    expect(gears.every(i => isSolid(c,i))).toBe(true);
  }
});

// Exercise the production physics at 60 Hz for each individual jump. Try
// several takeoff points and phases so lifts and moving targets can line up.
function canJump(course: CourseDef, from: number, to: number, times = [0,1,2,3,4,5,6,7]) {
  const a = course.platforms[from], b = course.platforms[to];
  const env = { course, island: null, bounds: course.bounds, players: [], props: [] };
  const motion = { land: 0 } as KordiMotion;
  const keys = idleInput();
  for (const time of times) {
    tickCourse(course,time);
    courseRuntime.litStars = 4;
    if (!isSolid(course,from)) continue;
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

it("allows the last eight comet jumps at a consistent rhythm", () => {
  const c = COURSES.symphony;
  for (let i=32;i<40;i++) {
    expect(canJump(c,i,i+1,[i*STAR_STEP+.6]), `from star ${i}`).toBe(true);
  }
});

it("requires timing to board each of the four current crossings", () => {
  const c = COURSES.lagoon;
  const rafts = c.platforms.flatMap((p,i) => p.behavior === "slide" ? [i] : []);
  expect(rafts).toHaveLength(4);
  for (const i of rafts) {
    const attempts = Array.from({length: 16}, (_,k) => canJump(c,i-1,i,[k*.4]));
    expect(attempts).toContain(false);
    expect(attempts).toContain(true);
  }
});

it("allows all three clock shortcuts, including the double step after the spring", () => {
  const c = COURSES.clockwork;
  const route = c.platforms.map((_,i)=>i).filter(i=>{
    const k = Math.round((c.platforms[i].y-.8)/.8)%12;
    return k<2 || k>9 || ["crumble","bounce"].includes(c.platforms[i].behavior ?? "");
  });
  expect(route.slice(1).filter((to,i)=>!canJump(c,route[i],to))).toEqual([]);
});
