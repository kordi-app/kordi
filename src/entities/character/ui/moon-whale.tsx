"use client";

import { useLayoutEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { carryPetSwim, createPetSwim, stepPetSwim, type PetMood } from "../model/pet-swim";
import type { KordiMotion } from "./kordi-model";
import { WhaleSculpt } from "./whale-sculpt";

/**
 * The baby moon-whale: a pet that swims after Kordi. It reacts to what Kordi
 * does, read from the same motion the body animates with — jumping makes it
 * hop and spout stars, sitting brings it into Kordi's arms, dancing sends it
 * round in circles, waving makes it flip. `glow` (0–1, the night) lights its
 * moon mark and belly.
 *
 * It is mounted inside Kordi's model (so every Kordi with a pet gets one, and
 * callers place nothing), but it does not live in Kordi's space: where it is
 * and which way it faces are kept in the world (model/pet-swim.ts), so it
 * trails behind with a lag of its own and Kordi turning on the spot doesn't
 * swing it round. Its group ignores its parent's transform to draw there.
 */

const SPARK_GEOMETRY = new THREE.OctahedronGeometry(0.05, 0);

const SPARKS = 7;

/** Its mood, from what Kordi is doing */
const MOODS: Partial<Record<NonNullable<KordiMotion["emote"]>, PetMood>> = { sit: "sit", dance: "dance", clap: "clap" };
/** How fast the tail beats in each mood (it beats faster the faster it swims, too) */
const TAIL_BEAT: Record<PetMood, number> = { follow: 3, sit: 1.2, dance: 7, clap: 6, fishing: 2.4 };

const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();

export interface WhaleAttack {
  mouth: THREE.Vector3;
  target: THREE.Vector3;
  aim: number;
  recoil: number;
  lift: number;
  paused: boolean;
  reduced: boolean;
}

export function MoonWhale({
  attack,
  motion,
  glow = 0,
  fishingPerch = false,
}: {
  attack?: WhaleAttack;
  motion: MutableRefObject<KordiMotion>;
  /** 0–1, or a ref the scene updates every frame (night falls without re-rendering) */
  glow?: number | RefObject<number>;
  fishingPerch?: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const stroke = useRef(0);
  const sparks = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef({
    swim: createPetSwim(),
    offset: new THREE.Vector3(),
    /** where Kordi is this frame (refilled, not reallocated: every whale in view steps each frame) */
    owner: { x: 0, y: 0, z: 0, heading: 0, scale: 1 },
    seeded: false,
    spoutAt: -Infinity,
    rising: false,
    flipAt: -Infinity,
    waving: false,
  });

  // The group draws where the swim says, in the world, whatever its parent
  // (Kordi's model) is doing. Done by taking over how its world matrix is
  // made, rather than by undoing the parent's transform in a frame callback:
  // those run before the scene has placed Kordi for this frame, so the pet
  // would be un-rotated by last frame's heading and wobble as Kordi turns.
  useLayoutEffect(() => {
    const group = root.current;
    if (!group) return;
    const place = () => {
      const swim = state.current.swim;
      const owner = group.parent?.matrixWorld.elements;
      const scale = owner ? Math.hypot(owner[0], owner[1], owner[2]) : 1;
      // Kordi just went through a portal or warped: it comes along instead of swimming across the map
      if (owner) carryPetSwim(swim, owner[12], owner[13], owner[14], scale);
      group.matrixWorld.compose(AT.set(swim.x, swim.y, swim.z).add(state.current.offset), group.quaternion, SIZE.setScalar(scale));
    };
    group.rotation.order = "YXZ"; // heading first, then nose up or down
    group.matrixAutoUpdate = false;
    group.updateMatrixWorld = () => {
      place();
      for (const child of group.children) child.updateMatrixWorld(true);
    };
    group.updateWorldMatrix = (updateParents, updateChildren) => {
      if (updateParents) group.parent?.updateWorldMatrix(true, false);
      place();
      if (updateChildren) for (const child of group.children) child.updateWorldMatrix(false, true);
    };
  }, []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const s = state.current;
    const m = motion.current;
    const group = root.current;
    const parent = group?.parent;
    if (!group || !parent || (attack?.paused && s.seeded)) return;
    if (!s.seeded) {
      // each whale bobs to its own beat (frame-time randomness, not render)
      s.seeded = true;
      s.swim.seed = Math.random() * 100;
      // nothing has been drawn yet: have Kordi's pose to start from
      parent.updateWorldMatrix(true, false);
    }

    // a jump (Kordi rising fast) makes it hop, and spout stars from its blowhole
    const rising = m.stretch > 0.55;
    const jumped = rising && !s.rising;
    if (jumped) s.spoutAt = t;
    s.rising = rising;

    // where Kordi is in the world (as last drawn: a frame's lag the spring hides) and where that sends the whale
    const owner = parent.matrixWorld.elements;
    const scale = Math.hypot(owner[0], owner[1], owner[2]);
    const mood = fishingPerch ? "fishing" : (m.emote ? MOODS[m.emote] : undefined) ?? "follow";
    const me = s.owner;
    me.x = owner[12];
    me.y = owner[13];
    me.z = owner[14];
    me.heading = Math.atan2(owner[8], owner[10]);
    me.scale = scale;
    stepPetSwim(
      s.swim,
      me,
      mood,
      t,
      dt,
      jumped,
    );
    // a wave makes it do a little flip
    const waving = m.emote === "wave";
    if (waving && !s.waving) s.flipAt = t;
    s.waving = waving;

    const flip = t - s.flipAt < 0.8 ? ((t - s.flipAt) / 0.8) * Math.PI * 2 : 0;
    // nose up as it climbs and down as it sinks, rolling gently
    const climb = THREE.MathUtils.clamp(s.swim.vy / (scale * 4), -0.5, 0.5);
    group.rotation.set(Math.sin(t * 1.3) * 0.12 - climb - flip, s.swim.yaw, Math.sin(t * 0.9) * 0.1);

    s.offset.set(0, 0, 0);
    if (attack?.aim) {
      const { target, aim, lift, recoil } = attack;
      const dx = target.x - s.swim.x, dz = target.z - s.swim.z;
      const yaw = Math.atan2(dx, dz);
      const turn = yaw - s.swim.yaw;
      const rise = attack.reduced ? 0 : .22 * aim;
      const pitch = -Math.atan2(target.y + 4 * lift - s.swim.y - rise, Math.hypot(dx, dz));
      s.offset.set(-Math.sin(yaw) * .2 * recoil, rise, -Math.cos(yaw) * .2 * recoil);
      group.rotation.y += aim * Math.atan2(Math.sin(turn), Math.cos(turn));
      group.rotation.x += aim * (pitch - group.rotation.x) - .14 * recoil;
      group.rotation.z *= 1 - aim;
      // The calf's nose is at z=2.6 before its 0.17 and 0.62 sculpt scales.
      attack.mouth.set(0, -.029, .262).multiplyScalar(scale).applyQuaternion(group.quaternion)
        .add(s.offset).add(AT.set(s.swim.x, s.swim.y, s.swim.z));
    }
    stroke.current += dt * (TAIL_BEAT[mood] + (attack?.recoil ?? 0) * 9 + Math.min(s.swim.speed, 4) * 1.5);

    // the spout: a fountain of little stars that rises, spreads and fades
    const age = t - s.spoutAt;
    sparks.current.forEach((spark, i) => {
      if (!spark) return;
      spark.visible = age < 0.9;
      if (!spark.visible) return;
      const a = (i / SPARKS) * Math.PI * 2;
      const spread = age * 0.6;
      spark.position.set(Math.cos(a) * spread, 0.25 + age * 1.4 - age * age * 1.2, Math.sin(a) * spread);
      spark.scale.setScalar(Math.max(0.01, 1 - age / 0.9));
      spark.rotation.y = t * 6 + i;
    });
  }, attack ? -.25 : 0);

  return (
    <group ref={root}>
      <group scale={0.62}>
        <WhaleSculpt calf stroke={stroke} glow={glow} />
        {Array.from({ length: SPARKS }, (_, i) => (
          <mesh
            key={i}
            geometry={SPARK_GEOMETRY}
            visible={false}
            ref={(mesh) => {
              sparks.current[i] = mesh;
            }}
          >
            <meshBasicMaterial color="#fff2b8" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
