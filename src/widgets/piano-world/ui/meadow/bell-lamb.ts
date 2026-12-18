import * as T from "three";
import { charge, formingTime, type Monster } from "../../engine/meadow-hunt";

/** GLB part origins are the joints. Only the pose and hit tint belong to this actor. */
export function buildBellLamb(source: T.Group, lamb: Monster) {
  const body = source.clone();
  function joint(name: string) {
    const mesh = body.getObjectByName(name);
    if (!(mesh instanceof T.Mesh)) throw new Error("Missing bell lamb joint " + name);
    return mesh;
  }
  const fleece = joint("Fleece");
  const velvet = (fleece.material as T.MeshStandardMaterial).clone();
  body.traverse(part => {
    if (part instanceof T.Mesh && part.name !== "Bell") part.material = velvet;
  });
  const head = joint("Face");
  const ears = [joint("EarL"), joint("EarR")];
  const bell = joint("Bell");
  const tail = joint("Tail");
  const scarf = joint("Kerchief");
  const knot = scarf.position.clone();
  const rump = tail.position.clone();
  const legs = ["FrontL", "FrontR", "BackL", "BackR"].map(name => {
    const foot = joint(name);
    return { foot, rest: foot.position.clone() };
  });
  for (const child of [...ears, joint("Horns"), joint("Forelock")]) head.attach(child);
  const neck = head.position.clone();
  const chest = fleece.position.clone();
  const hook = bell.position.clone();
  const { smoothstep } = T.MathUtils;

  return {
    body,
    pose(time: number) {
      const rush = lamb.rush;
      const run = !!rush && rush.age >= charge.windup;
      const prep = rush ? smoothstep(rush.age, 0, charge.windup) : 0;
      const braking = lamb.bounce / charge.recovery;
      const brace = prep + braking;
      const step = lamb.travel * Math.PI * 2 / (run ? 1.78 : .87);
      const walking = lamb.hop || (lamb.aggro && !rush && !lamb.bounce)
        ? smoothstep(lamb.travel, 0, .09) : 0;
      const idle = time * 3.4 + lamb.id;
      const recoil = Math.sin(Math.PI * lamb.hurt / .25);
      const paw = rush && !run ? Math.sin(Math.PI * 2 * rush.age / charge.windup) ** 2 : 0;
      const bob = .022 * Math.sin(idle) + lamb.height + (run ? .074 * Math.cos(step) : 0);
      const drop = bob - .1 * brace - .063 * recoil;

      body.rotation.y = lamb.yaw;
      const appear = 1 - lamb.dead / formingTime;
      body.scale.setScalar(smoothstep(appear, 0, .68) * (1 + .07 * Math.sin(Math.PI * appear)));
      fleece.position.y = chest.y + drop;
      fleece.scale.set(1 + .035 * brace, 1 + .019 * Math.sin(idle) - .052 * recoil, 1);
      tail.position.y = rump.y + drop;
      tail.rotation.y = .34 * Math.sin(idle * 1.8);
      head.position.set(neck.x, neck.y + drop - .038 * brace, neck.z + .065 * brace - .079 * recoil);
      head.rotation.set(-.18 + .035 * Math.sin(idle - .3) + .72 * brace - .13 * recoil,
        .14 * Math.sin(idle * .47) * (1 - brace), .052 * Math.sin(idle) + .16 * recoil);
      const flick = Math.sin(idle * 2.1) * .08 + .24 * Math.max(0, Math.cos(time * 2.7)) ** 9;
      ears[0].rotation.z = flick - .23 * brace;
      ears[1].rotation.z = -flick * .74 + .23 * brace;
      scarf.position.y = knot.y + drop;
      scarf.rotation.x = .22 * brace;
      bell.position.y = hook.y + drop - .086 * brace;
      bell.position.z = hook.z - .08 * brace;
      bell.rotation.z = .11 * Math.sin(idle - .45) + .29 * paw + .17 * Math.sin(step) * walking;
      bell.rotation.x = .26 * Math.sin(step - .6) * walking + .32 * Number(run) - .31 * braking;
      velvet.emissive.setRGB(.7 * recoil, .25 * recoil, .064 * recoil);

      // Diagonally opposed pairs trot. At speed the hind legs push off together.
      for (let i = 0; i < legs.length; i++) {
        const { foot, rest } = legs[i];
        const phase = run ? step + (i < 2 ? 0 : Math.PI) + (i % 2) * .52
          : step + (i === 1 || i === 2 ? Math.PI : 0);
        const scrape = i === 0 ? paw : 0;
        const lift = Math.max(0, Math.sin(phase)) * (run ? .16 : .105 * walking) + .13 * scrape;
        foot.rotation.x = Math.cos(phase) * (run ? .79 : .46 * walking) - .55 * scrape;
        foot.position.y = rest.y * Math.cos(foot.rotation.x) + lift;
      }
    },
    dispose() { velvet.dispose(); },
  };
}
