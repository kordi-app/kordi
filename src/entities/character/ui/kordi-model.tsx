"use client";

import { forwardRef, useRef, type MutableRefObject, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BODY_COLORS, DEFAULT_APPEARANCE } from "../model/catalog";
import type { Appearance, BodyColor, KordiEmote } from "../model/types";
import { Accessory, Eyes, Hat } from "./character-parts";
import { MoonWhale } from "./moon-whale";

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
const CHEEK = "#f2aaa2";
const FOOT = "#b48c5c";
/** Front-to-back squash of the body capsule; face parts are placed on this surface. */
const BODY_DEPTH = 0.9;

/**
 * Every Kordi in the world (you and everyone else) shares these: one set of
 * geometries and materials instead of a fresh copy per player.
 */
const PARTS = {
  foot: new THREE.SphereGeometry(1, 24, 16),
  body: new THREE.CapsuleGeometry(0.5, 0.42, 12, 32),
  arm: new THREE.SphereGeometry(1, 20, 16),
  cheek: new THREE.SphereGeometry(1, 16, 12),
  smile: new THREE.TorusGeometry(0.05, 0.011, 8, 24, Math.PI),
};
const SKIN = {
  foot: new THREE.MeshStandardMaterial({ color: FOOT, roughness: 0.6 }),
  cheek: new THREE.MeshStandardMaterial({ color: CHEEK, roughness: 0.6 }),
  ink: new THREE.MeshStandardMaterial({ color: INK, roughness: 0.4 }),
};

/** One shared body material per colour (created on first use). */
const BODY_SKINS = new Map<BodyColor, THREE.MeshStandardMaterial>();
function bodySkin(color: BodyColor) {
  let skin = BODY_SKINS.get(color);
  if (!skin) {
    skin = new THREE.MeshStandardMaterial({ color: BODY_COLORS[color], roughness: 0.42 });
    BODY_SKINS.set(color, skin);
  }
  return skin;
}

/**
 * Kordi built from primitives to match the 2D mascot: a soft bean body,
 * dot eyes with highlights, pink cheeks, a small smile, stubby arms, brown
 * feet.
 * feet — dressed in an {@link Appearance} (body colour, hat, face, accessory).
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
    let bodyY = Math.abs(Math.sin(phase)) * 0.07 * amount;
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

    const stepLength = 0.12 + run * 0.16;
    const lift = Math.cos(phase) * run * 0.22;
    if (leftFoot.current) leftFoot.current.position.set(-0.2, 0.06 + Math.max(0, lift), 0.04 + swing * stepLength + feetForward);
    if (rightFoot.current) rightFoot.current.position.set(0.2, 0.06 + Math.max(0, -lift), 0.04 - swing * stepLength + feetForward);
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

    if (leftArm.current) leftArm.current.rotation.set(leftArmX, 0, leftArmZ);
    if (rightArm.current) rightArm.current.rotation.set(rightArmX, 0, rightArmZ);
    if (body.current) {
      body.current.position.y = bodyY;
      // lean into acceleration and bank into turns (emotes keep their own posture)
      const lean = m.emote ? 0 : m.lean * 0.22 + run * 0.42;
      const bank = m.emote ? 0 : -m.bank * 0.18;
      body.current.rotation.set(lean, bodyRotY, bodyRotZ + bank);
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
      {/* feet stay on the ground while the body bobs */}
      <mesh ref={leftFoot} position={[-0.2, 0.06, 0.04]} scale={[0.15, 0.08, 0.2]} castShadow geometry={PARTS.foot} material={SKIN.foot} />
      <mesh ref={rightFoot} position={[0.2, 0.06, 0.04]} scale={[0.15, 0.08, 0.2]} castShadow geometry={PARTS.foot} material={SKIN.foot} />

      <group ref={body}>
        {/* body: a capsule squashed front-to-back reads as the mascot's bean */}
        <mesh position={[0, 0.72, 0]} scale={[1, 1, BODY_DEPTH]} castShadow geometry={PARTS.body} material={skin} />

        {/* arms */}
        <mesh ref={leftArm} position={[-0.53, 0.62, 0.02]} rotation={[0, 0, 0.5]} scale={[0.12, 0.2, 0.12]} castShadow geometry={PARTS.arm} material={skin} />
        <mesh ref={rightArm} position={[0.53, 0.62, 0.02]} rotation={[0, 0, -0.5]} scale={[0.12, 0.2, 0.12]} castShadow geometry={PARTS.arm} material={skin} />

        {/* face: big glossy eyes by default, set into the head's curve so they
            shine from the front without poking out in profile */}
        <Eyes face={appearance.face} />
        {[-0.32, 0.32].map((x) => (
          <mesh key={x} position={[x, 0.85, 0.345]} rotation={[0, x > 0 ? 0.6 : -0.6, 0]} scale={[0.09, 0.058, 0.02]} geometry={PARTS.cheek} material={SKIN.cheek} />
        ))}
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
