import { MathUtils, Vector3 } from "three";
import { fieldHeight } from "../../engine/meadow";
import { petDelay, type Hunt } from "../../engine/meadow-hunt";

export function createWaterShot() {
  return {
    mouth: new Vector3(), target: new Vector3(), age: Infinity, hitTime: -Infinity,
    aim: 0, recoil: 0, lift: 0, paused: false, reduced: false,
  };
}

export type WaterShot = ReturnType<typeof createWaterShot>;

/** Follow the scheduled hit. Never deal damage or invent a hit when the target escapes. */
export function stepWaterShot(shot: WaterShot, h: Hunt, pet: boolean, reduced: boolean) {
  const hit = h.hits.find(event => event.source === "pet");
  if (!pet || h.down) {
    shot.age = Infinity;
    shot.hitTime = -Infinity;
  } else if (hit) {
    shot.target.set(hit.x, fieldHeight(hit.x, hit.z) + .74 + h.slimes[hit.target].height, hit.z);
    shot.hitTime = h.time;
    shot.age = 0;
  } else if (h.pet && h.slimes[h.pet.id].hp) {
    const s = h.slimes[h.pet.id];
    shot.target.set(s.x, fieldHeight(s.x, s.z) + .74 + s.height, s.z);
    shot.age = h.time - h.pet.due;
  } else {
    shot.age = h.time - shot.hitTime;
  }
  const t = shot.age;
  shot.reduced = reduced;
  const ease = MathUtils.smoothstep;
  shot.aim = ease(t, -petDelay, -.115) * (1 - ease(t, .115, .33));
  shot.recoil = reduced ? 0 : ease(t, -.125, -.045) * (1 - ease(t, -.045, .16));
  shot.lift = reduced ? .06 : .29;
}
