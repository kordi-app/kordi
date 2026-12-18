import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import { createHuntAudio } from "../../audio/meadow";
import { crouch, fallTime, formingTime, stepHunt, windup, type Hunt } from "../../engine/meadow-hunt";
import type { PlayerSim } from "../../engine/player";
import { HallModelLoader } from "../hall-model-loader";
import { useWorldModelUrl } from "../world-model-url";
import { useBuilt } from "../island/shared";
import { useWorldMotion } from "../hooks/use-world-motion";
import type { Session } from "./session";
import { BladeTrail } from "./blade-trail";
import { swingPose } from "./sword-motion";
import { WaterJet } from "./water-jet";
import { stepWaterShot } from "./water-shot";
import { buildBellLamb } from "./bell-lamb";
import { buildEffects } from "./effects";

function useShapes() {
  return useLoader(HallModelLoader, useWorldModelUrl("meadow-hunt.glb")).scene;
}
function geometry(source: T.Group, name: string) {
  const part = source.getObjectByName(name);
  if (!(part instanceof T.Mesh)) throw new Error("Missing meadow model " + name);
  return part.geometry as T.BufferGeometry;
}

export function Sword({ session, skin }: { session: Session; skin: T.MeshStandardMaterial }) {
  const shapes = useShapes();
  const blade = useRef<T.Mesh>(null);
  return (
    <>
      <mesh scale={0.65} geometry={geometry(shapes, "Grasp")} material={skin} castShadow />
      <mesh ref={blade} scale={0.65} geometry={geometry(shapes, "Cadence")}>
        <meshStandardMaterial vertexColors roughness={0.27} metalness={0.18} />
      </mesh>
      <BladeTrail blade={blade} session={session} />
    </>
  );
}

export function buildBattle(source: T.Group, h: Hunt, lambModel: T.Group) {
  const group = new T.Group();
  group.name = "Windflower encounter";
  const light = new T.MeshBasicMaterial({ vertexColors: true });
  const ground = new T.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  const shadow = new T.MeshBasicMaterial({
    color: 0x17383a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  shadow.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec2 groundPoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\ngroundPoint = position.xz;",
    );
    shader.fragmentShader = "varying vec2 groundPoint;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      "diffuseColor.a *= 1.0 - smoothstep(.48, 1., length(groundPoint));\n#include <opaque_fragment>",
    );
  };
  const ripple = buildEffects(group);
  const actors = h.monsters.map((s) => {
    const holder = new T.Group();
    const shade = new T.Mesh(ground, shadow);
    shade.renderOrder = -1;
    group.add(holder);
    function place(p: PlayerSim["pos"]) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      holder.visible = d < 32 && s.dead < formingTime;
      if (!holder.visible) return false;
      holder.position.set(s.x, h.heightAt(s.x, s.z) + .026, s.z);
      holder.scale.setScalar(1 - T.MathUtils.smoothstep(d, 26, 32));
      return true;
    }

    if (s.species === "bell-lamb") {
      const lamb = buildBellLamb(lambModel, s, h.heightAt);
      holder.add(lamb.body, shade);
      shade.scale.set(1.12, 1, 1.08);
      return {
        update(p: PlayerSim["pos"]) {
          if (!place(p)) return;
          lamb.pose(h.time);
          shade.visible = s.hp > 0;
        },
        dispose: lamb.dispose,
      };
    }
    const body = new T.Group();
    const features = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 });
    const skin = new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.82,
      roughness: 0.26,
      vertexColors: true,
    });
    const rippleTime = { value: 0 },
      direction = { value: 0 };
    const sway = { value: 0 };
    // Apply the dent to both meshes so the eyes stay on the skin during a hit.
    const deform: T.Material["onBeforeCompile"] = (shader) => {
      shader.uniforms.impactTime = rippleTime;
      shader.uniforms.direction = direction;
      shader.uniforms.sway = sway;
      shader.vertexShader =
        "uniform float impactTime, direction, sway;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
          #include <begin_vertex>
          vec2 dir = vec2(sin(direction),cos(direction));
          float wave = dot(position.xz, dir) - (impactTime*1.82-1.);
          transformed.xz -= dir * .24 * impactTime * exp(-10.0*wave*wave);
          transformed.x += sway * max(0.0, position.y - 1.16);
        `,
        );
    };
    features.onBeforeCompile = deform;
    skin.onBeforeCompile = (shader, renderer) => {
      deform(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
         vec2 spot = (normal.xy - vec2(-.51, .48)) * vec2(1.0, 1.65);
         spot.y += .64 * spot.x;
         float gloss = 1.0 - smoothstep(.13, .17, length(spot));
         gloss += 1.0 - smoothstep(.038, .055, length(normal.xy - vec2(-.70, .30)));
         outgoingLight += vec3(.30, .63, .60) * rim + vec3(.8, .97, 1.) * gloss;
         diffuseColor.a += .17 * rim;
         #include <opaque_fragment>`,
      );
    };
    const shell = new T.Mesh(geometry(source, "Jelly"), skin);
    const heart = new T.Mesh(geometry(source, "Heart"), light);
    const face = new T.Mesh(geometry(source, "Sprout"), features);
    body.add(heart, shell, face);
    holder.add(body, shade);
    return {
      update(p: PlayerSim["pos"]) {
        if (!place(p)) return;
        const hit = s.hurt / 0.25;
        const t = h.time * 3.7 + 2.43 * s.id;
        const prep = s.jump ? T.MathUtils.smoothstep(s.jump.age, 0, windup) * Number(s.jump.age < windup) : 0;
        const hop = s.hop;
        const load = hop ? T.MathUtils.smoothstep(hop.age, 0, crouch) : 0;
        const lift = hop ? T.MathUtils.smoothstep(hop.age, crouch, crouch + 0.095) : 0;
        const { height, bounce } = s;
        const squash =
          0.046 * Math.sin(t) - 0.45 * prep - 0.15 * (load - lift) - (0.26 * bounce) / 0.28
          + (hop ? 0.43 : 0.18) * height - 0.24 * hit;
        const stretch = Math.max(0.38, 1 + squash);
        body.position.y = height;
        body.rotation.y = s.yaw + (s.aggro || hop ? 0 : 0.17 * Math.sin(t * 0.49));
        body.rotation.x = hop ? 0.09 * height : 0;
        // Spread a bead into a puddle, then spring up and settle on the same footprint.
        // Use the whole body so the face, flower and heart stay attached at every size.
        const phase = 1 - s.dead / formingTime;
        const spread = T.MathUtils.smoothstep(phase, 0, 0.46);
        const rise = T.MathUtils.smoothstep(phase, 0.18, 0.63);
        const settle = s.dead > 0 ? 0.16 * rise * (1 - T.MathUtils.smoothstep(phase, 0.63, 1))
          * Math.cos((phase - 0.63) * 13) : 0;
        const width = spread * (1.07 - 0.07 * rise) / Math.sqrt(stretch + settle);
        body.scale.set(width, (0.17 * spread + 0.83 * rise) * (stretch + settle), width);
        heart.position.set(
          0.084 * Math.sin(t - 0.6),
          0.41 + 0.07 * Math.sin(t - 0.9) - 0.13 * height,
          0.29 + 0.09 * prep - 0.10 * lift,
        );
        shade.scale.setScalar(spread * (0.75 - height * 0.21));
        sway.value = 0.13 * Math.sin(t - 0.5) + 0.5 * bounce - 0.18 * height;
        rippleTime.value = hit;
        direction.value = s.impact;
        skin.emissive.setRGB(hit * 1.7 + 0.35 * prep, hit * 0.8, hit * 0.36);
      },
      dispose() {
        features.dispose();
        skin.dispose();
      },
    };
  });
  return {
    group,
    step(p: PlayerSim["pos"], dt: number, eye = p) {
      for (const actor of actors) actor.update(eye);
      ripple.step(h, p, dt);
    },
    dispose() {
      for (const actor of actors) actor.dispose();
      for (const resource of [light, ground, shadow, ripple]) resource.dispose();
    },
  };
}

function advance(session: Session, s: PlayerSim, dt: number, pet: boolean) {
  const h = session.fight;
  h.facing = s.heading;
  stepHunt(h, dt, s.pos, s.pos.y - h.heightAt(s.pos.x, s.pos.z), pet);
  // The world placed the feet before this combat tick. Carry only this
  // frame's turn into the rig so contact, the trail and the hit test agree.
  session.pose.turn = h.facing - s.heading;
  s.heading = h.facing;
  session.pose.fall = h.down ? Math.min(1, h.down / fallTime) : Math.max(0, session.pose.fall - dt * 2.5);
  swingPose(session.pose, h.swing, dt);
  const back = h.knockback;
  session.pose.recoil = back.remaining > 0 ? Math.sin(Math.PI * back.remaining / back.duration) : 0;
  session.publish();
}

export function Battle({
  overview,
  session,
  sim,
  pet,
  sound,
}: {
  session: Session;
  sim: RefObject<PlayerSim>;
  overview?: PlayerSim["pos"];
  pet: boolean;
  sound: boolean;
}) {
  const models = useShapes();
  const lamb = useLoader(HallModelLoader, useWorldModelUrl(session.fight.field === "pasture" ? "bell-lamb.glb" : "meadow-hunt.glb")).scene;
  const view = useBuilt(() => buildBattle(models, session.fight, lamb));
  const motion = useWorldMotion();
  const audio = useRef<ReturnType<typeof createHuntAudio> | null>(null);
  useEffect(() => {
    const bank = createHuntAudio();
    audio.current = bank;
    return () => bank.dispose();
  }, []);
  useFrame(({ camera, size }, raw) => {
    const s = sim.current;
    const h = session.fight;
    const dt = session.active ? T.MathUtils.clamp(raw, 0, 0.05) : 0;
    if (dt) {
      advance(session, s, dt, pet);
      stepWaterShot(session.water, h, pet, motion.matches);
      session.damage.step(h, camera, size, motion.matches);
      if (sound) audio.current?.step(h);
    }
    view.step(s.pos, dt, overview);
  }, -0.5);
  return <>
    <primitive object={view.group} />
    {pet && <WaterJet shot={session.water} />}
  </>;
}
