import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import { createHuntAudio } from "../../audio/meadow";
import { entrance, fieldHeight } from "../../engine/meadow";
import { reach, slimeStats, stepHunt, windup, type Hunt, type Swing } from "../../engine/meadow-hunt";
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
      position={[0, -0.315, 0]}
      rotation={[0, 0, Math.PI]}
      scale={0.625}
      geometry={geometry(shapes, "Cadence")}
    >
      <meshStandardMaterial vertexColors roughness={0.27} metalness={0.18} />
    </mesh>
  );
}

function swingPose(pose: Session["pose"], swing: Swing | null) {
  const idlePitch = -1.37;
  pose.yaw = 0.56;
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
  const pitch = high ? -2.76 + sweep * 2.36 : stage === 1 ? -1.05 - 0.89 * sweep : -1.6 + 0.21 * sweep;
  pose.pitch += (pitch - idlePitch) * weight;
  pose.yaw += (yaw - pose.yaw) * weight;
  pose.lean = weight * (high ? 0.28 : 0.11) * sweep;
}

function buildBattle(source: T.Group, h: Hunt, english: boolean) {
  const group = new T.Group();
  group.name = "Windflower encounter";
  const features = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, side: T.DoubleSide });
  const light = new T.MeshBasicMaterial({ vertexColors: true });
  const ground = new T.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  const shadow = new T.MeshBasicMaterial({
    color: 0x17383a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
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
    const skin = new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.79,
      roughness: 0.26,
      vertexColors: true,
    });
    const rippleTime = { value: 0 },
      direction = { value: 0 };
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.impactTime = rippleTime;
      shader.uniforms.direction = direction;
      shader.vertexShader =
        "uniform float impactTime, direction;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
          #include <begin_vertex>
          vec2 dir = vec2(sin(direction),cos(direction));
          float wave = dot(position.xz, dir) - (impactTime*1.82-1.);
          transformed.xz -= dir * .24 * impactTime * exp(-10.0*wave*wave);
        `,
        );
    };
    const shell = new T.Mesh(geometry(source, "Jelly"), skin);
    const heart = new T.Mesh(geometry(source, "Heart"), light);
    const face = new T.Mesh(geometry(source, "Sprout"), features);
    const shade = new T.Mesh(ground, shadow);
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
        const squash =
          0.055 * Math.sin(t) - 0.45 * prep - (0.26 * s.bounce) / 0.28 + 0.18 * s.height - 0.24 * hit;
        const stretch = 1 + squash;
        holder.position.set(s.x, y + 0.026, s.z);
        body.position.y = s.height;
        body.rotation.y = s.yaw + (s.aggro ? 0 : 0.17 * Math.sin(t * 0.49));
        body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        heart.position.set(
          0.084 * Math.sin(t - 0.6),
          0.5 + 0.07 * Math.sin(t - 0.9) - 0.13 * s.height,
          0.16 + 0.26 * prep,
        );
        shade.scale.setScalar(0.75 - s.height * 0.21);
        rippleTime.value = hit;
        direction.value = s.impact;
        skin.emissive.setRGB(hit * 1.7 + 0.35 * prep, hit * 0.8, hit * 0.36);
        if (s.jump) mark.position.set(s.jump.x, fieldHeight(s.jump.x, s.jump.z) + 0.064, s.jump.z);
        if (label.visible) ripple.updateLabel(label, s.x, y + 1.96 + s.height, s.z, s.hp / slimeStats.hp);
      },
      dispose() {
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
      for (const resource of [features, light, ground, shadow, ring, cue, ripple]) resource.dispose();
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
