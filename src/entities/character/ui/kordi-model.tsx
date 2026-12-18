"use client";

import { forwardRef, lazy, Suspense, useEffect, useMemo, useRef, type MutableRefObject, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BODY_COLORS, DEFAULT_APPEARANCE } from "../model/catalog";
import { FACE_DESIGN } from "../model/face-design";
import type { Appearance, BodyColor, FaceId, KordiEmote } from "../model/types";
import { useWardrobeSculpt } from "./blender-wardrobe";
import { Accessory, Hat } from "./character-parts";
import { FACE_PAINT, FACE_STYLE } from "./kordi-face";
import { MoonWhale, type WhaleAttack } from "./moon-whale";
import { catchPose, type FishingMotion } from "../model/fishing-motion";
import { makeArm, makeBody, makeFoot } from "./kordi-geometry";

import type { TailorLook } from "../model/tailor";

const FishingRod = lazy(() => import("./fishing-rod").then(m => ({default:m.FishingRod})));
const TailorGarment = lazy(() => import("./tailor-garments").then((m) => ({ default: m.TailorGarment })));
const TailorSleeve = lazy(() => import("./tailor-garments").then((m) => ({ default: m.TailorSleeve })));
const TailorHeadwear = lazy(() => import("./tailor-accessories").then((m) => ({ default: m.TailorHeadwear })));
const TailorAccessory = lazy(() => import("./tailor-accessories").then((m) => ({ default: m.TailorAccessory })));

export interface KordiMotion {
  /** Walk-cycle phase; advances while moving. */
  phase: number;
  /** Speed relative to walking: 0 at rest, 1 walking, above 1 running. */
  amount: number;
  /** Emote being performed, if any */
  emote: KordiEmote | null;
  /** Current compression from ground contact or a bump. */
  land: number;
  /** -0.4–1: vertical speed while airborne → stretch when rising */
  stretch: number;
  /** -1–1: forward acceleration → lean into it (negative: braking, lean back) */
  lean: number;
  /** -1–1: turning while moving → bank into the turn */
  bank: number;
}

// Front-to-back clearance over the coat, including the moving strap and pendant.
// Keep arm and head anchors unchanged when layering a garment.
function accessoryFit(look: TailorLook | undefined, item: Appearance["accessory"]) {
  const id = look?.trinket ?? item;
  if (!look?.garment || !id || id === "glasses") return undefined;
  const cape = look.garment === "cloud-cape";
  const mantle = look.garment === "aurora-mantle";
  const bulky = cape || mantle;
  const depth = cape ? 1.27 : mantle ? 1.22 : 1.12;
  if (id === "moth-wings" || id === "comet-ribbon") return { "position-z": bulky ? -.126 : -.058 };
  if (id === "musicbox-brooch" || id === "compass-pin" || id === "bowtie") {
    return { "position-z": cape ? .132 : mantle ? .101 : .05 };
  }
  const strap = id === "tide-lantern" || id === "courier-satchel";
  const scale: [number,number,number] = [bulky ? 1.12 : 1.05, 1, depth + (strap ? .058 : 0)];
  return { scale, "position-y": cape && !strap ? .045 : 0 };
}

/** Arms trail the body: a soft spring on how far they're swept back. */
const ARM_STIFFNESS = 90;
const ARM_DAMPING = 9;

const UP = new THREE.Vector3(0, 1, 0);
const hip = new THREE.Vector3();
const heel = new THREE.Vector3();

const DOWN = new THREE.Vector3(0, -1, 0);
const armDirection = new THREE.Vector3();
const shoulder = new THREE.Vector3();
const armRotation = new THREE.Quaternion();

function poseArm(arm: THREE.Mesh | null, side: number, x: number, z: number, wave: number, clap: number, time: number) {
  if (!arm) return;
  arm.scale.y = 1;
  arm.position.set(side * 0.451, 0.754, 0.02);
  arm.rotation.set(x, 0, z, "XYZ");
  if (wave > 0.001) {
    const sweep = Math.sin(time * 11);
    arm.position.lerp(shoulder.set(0.475, 0.795, 0.065), wave);
    armDirection.set(0.60 + 0.30 * sweep, 0.80 - 0.25 * sweep, 0.25).normalize();
    arm.quaternion.slerp(armRotation.setFromUnitVectors(DOWN, armDirection), wave);
  }
  if (clap > 0.001) {
    // The shoulders roll around the belly as the palms turn inward. Each pivot
    // stays inside the torso and the original rounded mitten keeps its length.
    const close = THREE.MathUtils.smoothstep(0.5 - 0.5 * Math.cos(time * 13), 0.12, 0.85);
    arm.position.lerp(shoulder.set(side * (0.38 - 0.163 * close), 0.50 - 0.052 * close, 0.24 + 0.112 * close), clap);
    armDirection.set(side * (0.23 - 0.79 * close), 0.38 + 0.20 * close, 0.84 - 0.24 * close).normalize();
    arm.quaternion.slerp(armRotation.setFromUnitVectors(DOWN, armDirection), clap);
  }
}

/** The heel moves along the ground while the hip follows the torso through its bob, lean and turns. */
function poseFoot(foot: THREE.Mesh | null, ankle: THREE.Mesh | null, torso: THREE.Group, side: number, z: number, lift: number, stance: number) {
  if (!foot || !ankle) return;
  foot.position.set(side * (0.189 + .061 * stance), 0.064 + lift, z);
  foot.rotation.set(-lift * 1.12 * stance, side * stance * .28, 0);
  hip.set(side * 0.177, 0.236, 0).applyQuaternion(torso.quaternion).add(torso.position);
  heel.copy(foot.position);
  heel.y += 0.058;
  heel.z -= 0.045;
  ankle.position.lerpVectors(heel, hip, 0.5);
  const span = hip.sub(heel);
  ankle.scale.set(0.083, span.length() / 2 + 0.04, 0.087);
  ankle.quaternion.setFromUnitVectors(UP, span.normalize());
}

/**
 * Every Kordi in the world (you and everyone else) shares these: one set of
 * geometries and materials instead of a fresh copy per player.
 */
const PARTS = {
  foot: makeFoot(),
  ankle: new THREE.SphereGeometry(1, 16, 12),
  body: makeBody(),
  arm: makeArm(),
};
// Same pivots and face shader, fewer rings when a visitor occupies only
// a small part of the screen. Share these meshes across the entire crowd.
const DISTANT = {
  foot: makeFoot(true),
  ankle: new THREE.SphereGeometry(1, 10, 8),
  body: makeBody(true),
  arm: makeArm(true),
};
const SKIN = {
  foot: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }),
  ankle: new THREE.MeshStandardMaterial({ color: "#b58d66", roughness: 0.65 }),
};

/** Per-character eyelids share the same compiled program, with independent timing. */
function bodySkin(color: BodyColor, face: FaceId) {
  const blink = { value: 0 };
  const skin = new THREE.MeshStandardMaterial({ color: BODY_COLORS[color], vertexColors: true, roughness: .77 });
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.kordiBlink = blink;
    shader.uniforms.kordiBlush = { value: new THREE.Color(FACE_DESIGN.blush) };
    shader.uniforms.kordiExpression = { value: FACE_STYLE[face] };
    shader.vertexShader = "varying vec3 vMascotPoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvMascotPoint = position;",
    );
    shader.fragmentShader = `varying vec3 vMascotPoint; uniform vec3 kordiBlush; uniform float kordiExpression; uniform float kordiBlink;\n${FACE_PAINT}\n` + shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\nfloat kordiInkMask, kordiHighlight;\ndiffuseColor.rgb = kordiFace(diffuseColor.rgb, vMascotPoint, kordiBlush, kordiExpression, kordiInkMask, kordiHighlight);",
    ).replace(
      "#include <opaque_fragment>",
      `float fuzz = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)),0.0,1.0), 2.6);
       outgoingLight += (1.0 - kordiInkMask) * diffuseColor.rgb * vec3(.23,.18,.14) * fuzz;
       outgoingLight += vec3(.84,.90,1.) * kordiHighlight;
       #include <opaque_fragment>`,
    ).replace(
      "#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, kordiInkMask);",
    );
  };
  return { skin, setBlink(value: number) { blink.value = value; } };
}

/**
 * The 3D mascot, dressed in an {@link Appearance}.
 * Faces +z; the parent group handles position and heading.
 */
export const KordiModel = forwardRef<
  THREE.Group,
  {
    motion: MutableRefObject<KordiMotion>;
    scale?: number;
    distant?: boolean;
    appearance?: Appearance;
    tailoring?: TailorLook;
    fishing?: RefObject<FishingMotion>;
    petFishingPerch?: boolean;
    catchModel?: ReactNode;
    weapon?: (skin: THREE.MeshStandardMaterial) => ReactNode;
    petAttack?: WhaleAttack;
    grip?: {
      yaw: number; pitch: number; roll: number; lean: number; reach: number;
      arc: number; sink: number; bound: number; twist: number; lift: number; step: number; bank: number; turn: number; recoil: number; fall: number;
    };
    /** 0–1 (or a ref to it): how dark it is around Kordi (a pet glows at night) */
    glow?: number | RefObject<number>;
  }
>(function KordiModel({ motion, scale = 1, distant = false, appearance = DEFAULT_APPEARANCE, tailoring, fishing, petFishingPerch, catchModel, weapon, grip, petAttack, glow = 0 }, ref) {
  const { skin, setBlink } = useMemo(() => bodySkin(appearance.body, appearance.face), [appearance.body, appearance.face]);
  useEffect(() => () => skin.dispose(), [skin]);
  const idle = useRef({ age: 0, nextBlink: 0, weight: 0, reduced: false });
  useEffect(() => {
    const pref = matchMedia("(prefers-reduced-motion: reduce)");
    const state = idle.current;
    const update = () => { state.reduced = pref.matches; };
    update();
    pref.addEventListener("change", update);
    return () => pref.removeEventListener("change", update);
  }, []);
  const wardrobe = useWardrobeSculpt("kordi");
  const sculpt = distant ? null : wardrobe;
  const parts = distant ? DISTANT : PARTS;
  const footGeometry = sculpt?.find((part) => part.name === "Boot")?.geometry ?? parts.foot;
  const armGeometry = sculpt?.find((part) => part.name === "Mitten")?.geometry ?? parts.arm;
  const bodyGeometry = sculpt?.find((part) => part.name === "Body")?.geometry ?? parts.body;
  const leftFoot = useRef<THREE.Mesh>(null);
  const rightFoot = useRef<THREE.Mesh>(null);
  const leftAnkle = useRef<THREE.Mesh>(null);
  const rightAnkle = useRef<THREE.Mesh>(null);
  const leftArm = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Mesh>(null);
  const palm = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const squash = useRef<THREE.Group>(null);
  const emoteClock = useRef<{ emote: KordiEmote | null; time: number }>({ emote: null, time: 0 });
  const gesture = useRef({ wave: 0, clap: 0 });
  const armTrail = useRef({ angle: 0, velocity: 0 });

  useFrame((_, dt) => {
    const m = motion.current;
    const { phase, amount } = m;
    const rest = idle.current;
    rest.age += Math.min(dt,.1);
    if (rest.age > rest.nextBlink + .18 || !rest.nextBlink) rest.nextBlink = rest.age + 2.6 + Math.random()*3.7;
    const lid = (rest.age - rest.nextBlink) / .18;
    const fall = grip?.fall ?? 0;
    setBlink(fall > .15 ? 1 : rest.reduced || lid < 0 ? 0 : Math.sin(Math.PI*lid)**2);
    rest.weight = THREE.MathUtils.damp(rest.weight, m.emote || fishing || rest.reduced || Math.abs(m.stretch) > .01 || m.land > .01 || amount > .02 ? 0 : 1, 8, dt);
    const breath = rest.weight * Math.sin(rest.age*2.3 + .24*Math.sin(rest.age*.94) + skin.id);
    const swing = Math.sin(phase) * amount;
    const run = m.emote ? 0 : Math.max(0, amount - 1);
    // emote clock is local: restart whenever the emote changes
    const clock = emoteClock.current;
    if (clock.emote !== m.emote) {
      clock.emote = m.emote;
      clock.time = 0;
    }
    clock.time += dt;
    const t = clock.time;

    // walk cycle (the baseline every emote layers on top of)
    let leftArmX = -swing * 0.5;
    let rightArmX = swing * 0.5;
    let leftArmZ = 0.5 + .036*breath;
    let rightArmZ = -0.5 - .036*breath;
    let bodyY = Math.abs(swing) * 0.045;
    let bodyRotY = 0;
    let catchLean = 0;
    let bodyRotZ = Math.sin(phase) * 0.05 * amount;
    let feetForward = 0;
    let stride = 0, plant = 0, shift = 0, compress = 0, cutting = 0;

    switch (m.emote) {
      case "dance":
        bodyRotY = Math.sin(t * 4) * 0.6;
        bodyY = Math.abs(Math.sin(t * 8)) * 0.14;
        leftArmZ = 1.6 + Math.sin(t * 8) * 0.5;
        rightArmZ = -1.6 + Math.sin(t * 8 + Math.PI) * 0.5;
        break;
      case "sit":
        bodyY = -0.18;
        feetForward = 0.22;
        break;
    }

    // arms sweep back when you speed up and swing forward when you brake,
    // overshooting a little and settling — follow-through
    const trail = armTrail.current;
    const step = Math.min(dt, 1 / 30);
    trail.velocity += (-ARM_STIFFNESS * (trail.angle - m.lean * 0.9) - ARM_DAMPING * trail.velocity) * step;
    trail.angle += trail.velocity * step;
    if (!m.emote) {
      leftArmX += trail.angle;
      rightArmX += trail.angle;
    }

    const weights = gesture.current;
    const blend = -Math.expm1(-28 * dt);
    weights.wave += (Number(m.emote === "wave") - weights.wave) * blend;
    weights.clap += (Number(m.emote === "clap") - weights.clap) * blend;
    if (!fishing) {
      poseArm(leftArm.current, -1, leftArmX, -leftArmZ, 0, weights.clap, t);
      poseArm(rightArm.current, 1, rightArmX, -rightArmZ, weights.wave, weights.clap, t);
      if (grip && rightArm.current && palm.current) {
        const arm = rightArm.current;
        const hand = palm.current;
        // A free mitten performs the gesture. The hilt sits across the rounded
        // palm and rotates independently from the short arm throughout a cut.
        hand.visible = fall < .28 && (!m.emote || grip.reach > 0);
        if (hand.visible) {
          cutting = grip.reach;
          // Keep the shoulder rooted on the coat. The wrist closes across the
          // belly on the backhand before the point changes direction.
          const side = Math.sin(grip.arc), front = Math.cos(grip.arc);
          const radius = tailoring?.garment === "cloud-cape" ? .55 : tailoring?.garment ? .515 : .47;
          arm.position.set(radius * side, .71 + .086 * cutting + .16 * grip.lift, .94 * radius * front);
          const bend = .46 * cutting * front;
          armDirection.set(side - bend, -.57 * (1 - cutting) + .83 * grip.lift
            + .08 * swing * (1 - cutting), front + .17 * cutting).normalize();
          arm.quaternion.setFromUnitVectors(DOWN, armDirection);
          if (leftArm.current) {
            const guard = 1 - cutting;
            leftArm.current.position.set(-radius * .985, .733, .064);
            leftArm.current.rotation.x -= .6 * guard + 1.18 * grip.twist + .27 * cutting;
            leftArm.current.rotation.z -= .32 * guard + .62 * cutting;
          }
          bodyRotY = grip.twist;
          bodyRotZ -= 1.1 * grip.bank;
          catchLean += grip.lean - .14 * grip.recoil;
          // Compress the whole silhouette on the load and let the hips travel
          // past the planted foot. Keep the physical controller at the support base.
          compress = grip.sink * .91 + .07 * grip.recoil;
          bodyY -= .33 * grip.sink + .044 * grip.recoil;
          const walking = Math.min(1, amount);
          stride = grip.step * (1 - walking);
          plant = grip.step * (1.26 - .66 * walking);
          shift = .82 * grip.bank;
          // Compensate for the shoulder turn so the edge tracks the intended cut.
          hand.rotation.set(grip.pitch - .6 * grip.lean + .027 * breath, grip.yaw - grip.twist, 0, "YXZ");
          hand.rotateY(grip.roll);
          hand.quaternion.premultiply(armRotation.copy(arm.quaternion).invert());
        }
      }
    } else {
      const show = catchPose(fishing.current, Date.now());
      // Brace the body under a heavy catch before lifting. The feet stay on the bank.
      if (show && !fishing.current.reduced) {
        bodyY += 0.036 * show.framing - (.068 + .032 * show.load) * show.brace;
        bodyRotZ += show.bank;
        catchLean = .105 * show.brace - .19 * show.pull - (0.055 + .085 * show.load) * (fishing.current.catchGrip?.effort ?? 0) * show.framing;
      }
    }
    if (body.current) {
      body.current.position.set(shift, bodyY + .008*breath, plant);
      body.current.scale.set(1 - .006*breath, 1 + .011*breath, 1 - .006*breath);
      // Only the soft torso and its clothing compress. Carry the arm anchors
      // with the changing surface without stretching the sword or its grip.
      if (torso.current) {
        const breadth = 1 / Math.sqrt(1 - compress);
        if (compress && rightArm.current && leftArm.current) {
          const stretch = shoulder.set(breadth, 1 - compress, breadth);
          rightArm.current.position.multiply(stretch);
          leftArm.current.position.multiply(stretch);
        }
        torso.current.scale.set(breadth, 1 - compress, breadth * 1.04);
      }
      // lean into acceleration and bank into turns (emotes keep their own posture)
      const lean = m.emote ? 0 : m.lean * 0.22 + run * 0.42;
      const bank = m.emote ? 0 : -m.bank * 0.18;
      body.current.rotation.set(lean * (1 - .85 * cutting) + catchLean, bodyRotY, bodyRotZ + bank * (1 - cutting));
      const reach = swing * (0.12 + run * 0.11);
      const lift = Math.cos(phase) * run * 0.22;
      // Weight transfers from the back foot before the blade arrives. The
      // front heel stays put through contact, then lifts on the return.
      const stance = cutting * Math.max(0, 1 - amount);
      const advance = THREE.MathUtils.smoothstep(stride, -.015, .138);
      const heel = .085 * Math.sin(Math.PI * advance) * stance;
      poseFoot(leftFoot.current, leftAnkle.current, body.current, -1,
        .04 + feetForward + reach + Math.min(0, stride) - .045 * stance,
        Math.max(0, lift) + .047 * Math.max(0, stride / .24) * stance, stance);
      poseFoot(rightFoot.current, rightAnkle.current, body.current, 1,
        .04 + feetForward - reach + .42 * advance * stance, Math.max(0, -lift) + heel, stance);
    }
    // squash on landing, stretch on the way up — volume roughly preserved
    if (squash.current) {
      // Let the knees give first, then settle the whole silhouette on its back.
      const drop = rest.reduced ? Number(fall > 0) : THREE.MathUtils.smoothstep(fall, .15, .72);
      const settle = rest.reduced ? 0 : Math.sin(Math.PI * THREE.MathUtils.smoothstep(fall, .72, 1));
      const brace = rest.reduced ? 0 : Math.sin(Math.PI * THREE.MathUtils.smoothstep(fall, 0, .48));
      squash.current.rotation.set(.16 * brace - 1.44 * drop + .07 * settle, grip?.turn ?? 0, .12 * drop, "YXZ");
      squash.current.position.y = (grip?.bound ?? 0) + .41 * drop + .027 * settle;
      const flat = .13 * brace + m.land * 0.28 - Math.max(m.stretch, 0) * 0.09;
      squash.current.scale.set(1 + flat * 0.6, 1 - flat, 1 + flat * 0.6);
    }
  }, grip ? -0.1 : 0);

  return (
    <group ref={ref} scale={scale}>
      <group ref={squash}>
      <mesh ref={leftFoot} position={[-0.189, 0.064, 0.04]} castShadow geometry={footGeometry} material={SKIN.foot} />
      <mesh ref={rightFoot} position={[0.189, 0.064, 0.04]} castShadow geometry={footGeometry} material={SKIN.foot} />
      <mesh ref={leftAnkle} position={[-0.18, 0.18, 0]} scale={[0.083, 0.10, 0.087]} geometry={parts.ankle} material={SKIN.ankle} />
      <mesh ref={rightAnkle} position={[0.18, 0.18, 0]} scale={[0.083, 0.10, 0.087]} geometry={parts.ankle} material={SKIN.ankle} />

      <group ref={body}>
        {/* Give the torso and fitted layers the same depth while keeping hand-held items at their original scale. */}
        <group ref={torso} scale-z={1.04}>
          <mesh castShadow geometry={bodyGeometry} material={skin} />
          {tailoring?.garment && <Suspense fallback={null}><TailorGarment id={tailoring.garment} /></Suspense>}
          {tailoring?.headwear ? <Suspense fallback={null}><TailorHeadwear id={tailoring.headwear} /></Suspense> : appearance.hat ? <Hat motion={motion} hat={appearance.hat} /> : null}
          {(tailoring?.trinket || appearance.accessory) && (
            <group key={tailoring?.trinket ?? appearance.accessory ?? undefined} {...accessoryFit(tailoring,appearance.accessory)}>
              {tailoring?.trinket ? <Suspense fallback={null}><TailorAccessory id={tailoring.trinket} /></Suspense>
                : appearance.accessory ? <Accessory accessory={appearance.accessory} /> : null}
            </group>
          )}
        </group>
        <mesh ref={leftArm} position={[-0.451, 0.754, 0.02]} rotation={[0, 0, -0.5]} castShadow geometry={armGeometry} material={skin}>
          {tailoring?.garment && <Suspense fallback={null}><TailorSleeve id={tailoring.garment} /></Suspense>}
        </mesh>
        <mesh ref={rightArm} position={[0.451, 0.754, 0.02]} rotation={[0, 0, 0.5]} castShadow geometry={armGeometry} material={skin}>
          {weapon && <group ref={palm} position={[0, -.253, 0]}>
            {weapon(skin)}
          </group>}
          {tailoring?.garment && <Suspense fallback={null}><TailorSleeve id={tailoring.garment} /></Suspense>}
        </mesh>

        {fishing && <Suspense fallback={null}><FishingRod body={body} leftArm={leftArm} rightArm={rightArm} state={fishing} catchModel={catchModel}/></Suspense>}
      </group>
      </group>
      {/* the pet swims after Kordi in the world: mounted here, but not carried by this group's heading (moon-whale.tsx) */}
      {appearance.pet === "moon-whale" ? <MoonWhale attack={petAttack} motion={motion} glow={glow} fishingPerch={petFishingPerch} /> : null}
    </group>
  );
});
