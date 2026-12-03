"use client";

import { forwardRef, useRef, type MutableRefObject, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BODY_COLORS, DEFAULT_APPEARANCE } from "../model/catalog";
import type { Appearance, BodyColor, KordiEmote } from "../model/types";
import { Accessory, Eyes, Hat } from "./character-parts";
import { MoonWhale } from "./moon-whale";
import { makeArm, makeBody, makeFoot } from "./kordi-geometry";

export interface KordiMotion {
  /** Walk-cycle phase; advances while moving. */
  phase: number;
  /** Speed relative to walking: 0 at rest, 1 walking, above 1 running. */
  amount: number;
  /** Emote being performed, if any */
  emote: KordiEmote | null;
  /** 0–1: fresh hard landing → squash (decays in the scene) */
  land: number;
  /** -0.4–1: vertical speed while airborne → stretch when rising */
  stretch: number;
  /** -1–1: forward acceleration → lean into it (negative: braking, lean back) */
  lean: number;
  /** -1–1: turning while moving → bank into the turn */
  bank: number;
}

/** Arms trail the body: a soft spring on how far they're swept back. */
const ARM_STIFFNESS = 90;
const ARM_DAMPING = 9;

const INK = "#221d19";
const UP = new THREE.Vector3(0, 1, 0);
const hip = new THREE.Vector3();
const heel = new THREE.Vector3();

/** The heel moves along the ground while the hip follows the torso through its bob, lean and turns. */
function poseFoot(foot: THREE.Mesh | null, ankle: THREE.Mesh | null, torso: THREE.Group, side: number, z: number, lift: number) {
  if (!foot || !ankle) return;
  foot.position.set(side * 0.189, 0.064 + lift, z);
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
  smile: new THREE.TorusGeometry(0.05, 0.011, 8, 24, Math.PI),
};
const SKIN = {
  foot: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }),
  ankle: new THREE.MeshStandardMaterial({ color: "#b58d66", roughness: 0.65 }),
  ink: new THREE.MeshStandardMaterial({ color: INK, roughness: 0.4 }),
};

/** One shared body material per colour (created on first use). */
const BODY_SKINS = new Map<BodyColor, THREE.MeshStandardMaterial>();
function bodySkin(color: BodyColor) {
  let skin = BODY_SKINS.get(color);
  if (!skin) {
    skin = new THREE.MeshStandardMaterial({ color: BODY_COLORS[color], vertexColors: true, roughness: 0.54 });
    // Paint the cheeks on the curved surface so the blush stays smooth even in the wardrobe close-up.
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.kordiBlush = { value: new THREE.Color("#efa49d") };
      shader.vertexShader = "varying vec3 vMascotPoint;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nvMascotPoint = position;",
      );
      shader.fragmentShader = "varying vec3 vMascotPoint; uniform vec3 kordiBlush;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 cheek = (vec2(abs(vMascotPoint.x), vMascotPoint.y) - vec2(0.325, 0.856)) / vec2(0.081, 0.059);
        float blush = (1.0 - smoothstep(0.78, 1.04, length(cheek))) * step(0.2, vMascotPoint.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, kordiBlush, 0.78 * blush);`,
      );
    };
    BODY_SKINS.set(color, skin);
  }
  return skin;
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
    appearance?: Appearance;
    /** 0–1 (or a ref to it): how dark it is around Kordi (a pet glows at night) */
    glow?: number | RefObject<number>;
  }
>(function KordiModel({ motion, scale = 1, appearance = DEFAULT_APPEARANCE, glow = 0 }, ref) {
  const skin = bodySkin(appearance.body);
  const leftFoot = useRef<THREE.Mesh>(null);
  const rightFoot = useRef<THREE.Mesh>(null);
  const leftAnkle = useRef<THREE.Mesh>(null);
  const rightAnkle = useRef<THREE.Mesh>(null);
  const leftArm = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Mesh>(null);
  const body = useRef<THREE.Group>(null);
  const squash = useRef<THREE.Group>(null);
  const emoteClock = useRef<{ emote: KordiEmote | null; time: number }>({ emote: null, time: 0 });
  const armTrail = useRef({ angle: 0, velocity: 0 });

  useFrame((_, dt) => {
    const m = motion.current;
    const { phase, amount } = m;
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
    let leftArmZ = 0.5;
    let rightArmZ = -0.5;
    let bodyY = Math.abs(swing) * 0.045;
    let bodyRotY = 0;
    const bodyRotZ = Math.sin(phase) * 0.05 * amount;
    let feetForward = 0;

    switch (m.emote) {
      case "wave":
        rightArmZ = -2.4 + Math.sin(t * 12) * 0.35; // arm up, waving
        break;
      case "clap": {
        const clap = Math.abs(Math.sin(t * 9));
        leftArmZ = 1.2 - clap * 0.6;
        rightArmZ = -1.2 + clap * 0.6;
        leftArmX = rightArmX = -0.9;
        break;
      }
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

    if (leftArm.current) leftArm.current.rotation.set(leftArmX, 0, -leftArmZ);
    if (rightArm.current) rightArm.current.rotation.set(rightArmX, 0, -rightArmZ);
    if (body.current) {
      body.current.position.y = bodyY;
      // lean into acceleration and bank into turns (emotes keep their own posture)
      const lean = m.emote ? 0 : m.lean * 0.22 + run * 0.42;
      const bank = m.emote ? 0 : -m.bank * 0.18;
      body.current.rotation.set(lean, bodyRotY, bodyRotZ + bank);
      const reach = swing * (0.12 + run * 0.11);
      const lift = Math.cos(phase) * run * 0.22;
      poseFoot(leftFoot.current, leftAnkle.current, body.current, -1, 0.04 + feetForward + reach, Math.max(0, lift));
      poseFoot(rightFoot.current, rightAnkle.current, body.current, 1, 0.04 + feetForward - reach, Math.max(0, -lift));
    }
    // squash on landing, stretch on the way up — volume roughly preserved
    if (squash.current) {
      const flat = m.land * 0.28 - Math.max(m.stretch, 0) * 0.09;
      squash.current.scale.set(1 + flat * 0.6, 1 - flat, 1 + flat * 0.6);
    }
  });

  return (
    <group ref={ref} scale={scale}>
      <group ref={squash}>
      <mesh ref={leftFoot} position={[-0.189, 0.064, 0.04]} castShadow geometry={PARTS.foot} material={SKIN.foot} />
      <mesh ref={rightFoot} position={[0.189, 0.064, 0.04]} castShadow geometry={PARTS.foot} material={SKIN.foot} />
      <mesh ref={leftAnkle} position={[-0.18, 0.18, 0]} scale={[0.083, 0.10, 0.087]} geometry={PARTS.ankle} material={SKIN.ankle} />
      <mesh ref={rightAnkle} position={[0.18, 0.18, 0]} scale={[0.083, 0.10, 0.087]} geometry={PARTS.ankle} material={SKIN.ankle} />

      <group ref={body}>
        <mesh castShadow geometry={PARTS.body} material={skin} />
        <mesh ref={leftArm} position={[-0.451, 0.754, 0.02]} rotation={[0, 0, -0.5]} castShadow geometry={PARTS.arm} material={skin} />
        <mesh ref={rightArm} position={[0.451, 0.754, 0.02]} rotation={[0, 0, 0.5]} castShadow geometry={PARTS.arm} material={skin} />
        {/* face: big glossy eyes by default, set into the head's curve so they
            shine from the front without poking out in profile */}
        <Eyes face={appearance.face} />
        <mesh position={[0, 0.9, 0.447]} rotation={[0, 0, Math.PI]} geometry={PARTS.smile} material={SKIN.ink} />

        {appearance.hat ? <Hat hat={appearance.hat} /> : null}
        {appearance.accessory ? <Accessory accessory={appearance.accessory} /> : null}

      </group>
      </group>
      {/* the pet swims after Kordi in the world: mounted here, but not carried by this group's heading (moon-whale.tsx) */}
      {appearance.pet === "moon-whale" ? <MoonWhale motion={motion} glow={glow} /> : null}
    </group>
  );
});
