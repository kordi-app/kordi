import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import { createHuntAudio } from "../../audio/meadow";
import { entrance, fieldHeight } from "../../engine/meadow";
import { crouch, reach, slimeStats, stepHunt, windup, type Hunt, type Swing } from "../../engine/meadow-hunt";
import { placePlayer, type PlayerSim } from "../../engine/player";
import { HallModelLoader } from "../hall-model-loader";
import { useWorldModelUrl } from "../world-model-url";
import { useBuilt } from "../island/shared";
import type { Session } from "./session";
import { buildEffects } from "./effects";

function useShapes() {
  return useLoader(HallModelLoader, useWorldModelUrl("meadow-hunt.glb")).scene;
}
function geometry(source: T.Group, name: string) {
  const part = source.getObjectByName(name);
  if (!(part instanceof T.Mesh)) throw new Error("Missing meadow model " + name);
  return part.geometry as T.BufferGeometry;
}

export function Sword() {
  const shapes = useShapes();
  return (
    <mesh
      scale={0.65}
      geometry={geometry(shapes, "Cadence")}
    >
      <meshStandardMaterial vertexColors roughness={0.27} metalness={0.18} />
    </mesh>
  );
}

function swingPose(pose: Session["pose"], swing: Swing | null) {
  const idlePitch = 0.91;
  pose.yaw = 1.04;
  pose.roll = -1.22;
  pose.reach = 0;
  pose.pitch = idlePitch;
  pose.lean = 0;
  if (!swing) return;
  const { stage, age, contact, duration } = swing;
  const t = age - contact;
  const sweep = T.MathUtils.smootherstep(t, -0.125, 0.115);
  const weight =
    T.MathUtils.smoothstep(age, 0, contact * 0.55) *
    (1 - T.MathUtils.smoothstep(age, contact + 0.08, duration));
  const high = stage === 2;
  const yaw = high ? 0.2 - sweep * 0.82 : (stage === 1 ? -1 : 1) * (1.45 - 2.85 * sweep) - 0.32;
  const pitch = high ? 0.37 + sweep * 1.68 : stage === 1 ? 1.94 - 0.88 * sweep : 1.48 + 0.23 * sweep;
  pose.reach = weight;
  pose.roll += ((high ? -1.57 : stage === 1 ? -0.35 : 0.06) - pose.roll) * weight;
  pose.pitch += (pitch - idlePitch) * weight;
  pose.yaw += (yaw - pose.yaw) * weight;
  pose.lean = weight * (high ? 0.28 : 0.11) * sweep;
}

function buildBattle(source: T.Group, h: Hunt, english: boolean) {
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
  const ring = new T.RingGeometry(reach.landing - 0.07, reach.landing, 48).rotateX(-Math.PI / 2);
  const cue = new T.MeshBasicMaterial({
    color: 0xff642a,
    transparent: true,
    opacity: 0.91,
    depthWrite: false,
  });
  const ripple = buildEffects(group, english);
  const actors = h.slimes.map((s) => {
    const holder = new T.Group();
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
    const shade = new T.Mesh(ground, shadow);
    shade.renderOrder = -1;
    const mark = new T.Mesh(ring, cue);
    const label = ripple.label();
    body.add(heart, shell, face);
    holder.add(body, shade);
    group.add(holder, mark);
    return {
      update(p: PlayerSim["pos"]) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        holder.visible = !!s.hp && d < 32;
        mark.visible = holder.visible && !!s.jump;
        label.visible = holder.visible && d < 9;
        if (!holder.visible) return;
        const y = fieldHeight(s.x, s.z);
        const hit = s.hurt / 0.25;
        const t = h.time * 3.7 + 2.43 * s.id;
        const prep = s.jump ? T.MathUtils.smoothstep(s.jump.age, 0, windup) * Number(s.jump.age < windup) : 0;
        const hop = s.hop;
        const load = hop ? T.MathUtils.smoothstep(hop.age, 0, crouch) : 0;
        const lift = hop ? T.MathUtils.smoothstep(hop.age, crouch, crouch + 0.095) : 0;
        const squash =
          0.046 * Math.sin(t) - 0.45 * prep - 0.15 * (load - lift) - (0.26 * s.bounce) / 0.28
          + (hop ? 0.43 : 0.18) * s.height - 0.24 * hit;
        const stretch = Math.max(0.38, 1 + squash);
        holder.position.set(s.x, y + 0.026, s.z);
        body.position.y = s.height;
        body.rotation.y = s.yaw + (s.aggro || hop ? 0 : 0.17 * Math.sin(t * 0.49));
        body.rotation.x = hop ? 0.09 * s.height : 0;
        body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        heart.position.set(
          0.084 * Math.sin(t - 0.6),
          0.41 + 0.07 * Math.sin(t - 0.9) - 0.13 * s.height,
          0.29 + 0.09 * prep - 0.10 * lift,
        );
        shade.scale.setScalar(0.75 - s.height * 0.21);
        sway.value = 0.13 * Math.sin(t - 0.5) + 0.5 * s.bounce - 0.18 * s.height;
        rippleTime.value = hit;
        direction.value = s.impact;
        skin.emissive.setRGB(hit * 1.7 + 0.35 * prep, hit * 0.8, hit * 0.36);
        if (s.jump) mark.position.set(s.jump.x, fieldHeight(s.jump.x, s.jump.z) + 0.064, s.jump.z);
        if (label.visible) ripple.updateLabel(label, s.x, y + 1.96 + s.height, s.z, s.hp / slimeStats.hp);
      },
      dispose() {
        features.dispose();
        skin.dispose();
      },
    };
  });
  return {
    group,
    step(p: PlayerSim["pos"], dt: number, camera: T.Camera) {
      for (const actor of actors) actor.update(p);
      ripple.step(h, p, dt, camera);
    },
    dispose() {
      for (const actor of actors) actor.dispose();
      for (const resource of [light, ground, shadow, ring, cue, ripple]) resource.dispose();
    },
  };
}

function advance(session: Session, s: PlayerSim, dt: number, pet: boolean) {
  const h = session.fight;
  h.facing = s.heading;
  stepHunt(h, dt, s.pos, s.pos.y - fieldHeight(s.pos.x, s.pos.z), pet);
  if (h.swing) s.heading = h.swing.yaw;
  if (h.revive) {
    placePlayer(s, entrance.x, fieldHeight(entrance.x, entrance.z), entrance.z);
    h.revive = false;
  }
  swingPose(session.pose, h.swing);
  session.publish();
}

export function Battle({
  session,
  sim,
  pet,
  english,
  sound,
}: {
  session: Session;
  sim: RefObject<PlayerSim>;
  pet: boolean;
  english: boolean;
  sound: boolean;
}) {
  const models = useShapes();
  const view = useBuilt(() => buildBattle(models, session.fight, english));
  const audio = useRef<ReturnType<typeof createHuntAudio> | null>(null);
  useEffect(() => {
    const bank = createHuntAudio();
    audio.current = bank;
    return () => bank.dispose();
  }, []);
  useFrame(({ camera }, raw) => {
    const s = sim.current;
    const h = session.fight;
    const dt = session.active && !document.hidden ? T.MathUtils.clamp(raw, 0, 0.05) : 0;
    if (dt) {
      advance(session, s, dt, pet);
      if (sound) audio.current?.step(h);
    }
    view.step(s.pos, dt, camera);
  }, -0.5);
  return <primitive object={view.group} />;
}
