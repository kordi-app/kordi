"use client";

import { useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { RemotePlayer } from "../net/protocol";
import { fallsLift } from "../engine/falls-lift";
import { HALL_CAST_LENGTH } from "../engine/hall-shore";
import { SEA, waterLevelAt } from "../engine/water";
import { CASE_H, PRESS_DEPTH, keyAt, type KeyRange } from "../engine/layout";
import { stepGait } from "../engine/player";
import { RemoteMotion } from "../net/remote-motion";
import { IDLE_ROD, type FishingMotion, DEFAULT_APPEARANCE, TAILOR_STOCK, type TailorLook, type Appearance, type KordiMotion } from "@/entities/character";
import { KordiModel } from "@/entities/character/three";
import { useLabelTexture } from "./label-texture";
import { crownLabelLift, EmoteBubble } from "./emote-bubble";
import type { EmoteId } from "../engine/interactables";

const SCALE = 1.6;
/** Name tags fade between these camera distances, so a crowd far off doesn't become a wall of labels */
const TAG_NEAR = 24;
const TAG_FAR = 40;
const TAG_MIN_OPACITY = 0.2;

/** An older client can share a region with someone wearing newer merchandise. */
function remoteTailoring(wire?: Partial<TailorLook>): TailorLook {
  return {
    garment: wire?.garment && TAILOR_STOCK.garment.includes(wire.garment) ? wire.garment : null,
    headwear: wire?.headwear && TAILOR_STOCK.headwear.includes(wire.headwear) ? wire.headwear : null,
    trinket: wire?.trinket && TAILOR_STOCK.trinket.includes(wire.trinket) ? wire.trinket : null,
  };
}

/** The avatar, name tag and fishing rod follow the same interpolated pose. */
export function RemoteKordi({
  id,
  name,
  remotes,
  course,
  distanceLod = false,
  keys,
  car = fallsLift,
  glow = 0,
}: {
  id: string;
  name: string;
  remotes: RefObject<Map<string, RemotePlayer>>;
  /** on the jump course the floor is platforms, not keys */
  course: boolean;
  distanceLod?: boolean;
  /** the region's stretch of keyboard */
  keys?: KeyRange;
  /** how dark it is here (a pet glows at night), kept current by the scene */
  car?: typeof fallsLift;
  glow?: number | RefObject<number>;
}) {
  const group = useRef<THREE.Group>(null);
  const [distant, setDistant] = useState(false);
  const tag = useRef<THREE.SpriteMaterial>(null);
  const motion = useRef<KordiMotion>({ phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 });
  const fishing = useRef<FishingMotion>({...IDLE_ROD,distance:HALL_CAST_LENGTH/SCALE,waterY:SEA.level/SCALE,reduced:false});
  const [holdingRod,setHoldingRod] = useState(false);
  const rodShown = useRef(false);
  const initial = remotes.current.get(id);
  const pos = useRef(new THREE.Vector3(initial?.x ?? 0, 0, initial?.z ?? 0));
  const [movement] = useState(() => new RemoteMotion());
  const { texture, aspect } = useLabelTexture(name, { nameTag: true });
  // the emote bubble is React state, but only changes when the emote does
  const [emote, setEmote] = useState<EmoteId | null>(null);
  const emoteShown = useRef<EmoteId | null>(null);
  // their look, likewise: re-rendered only when it changes
  const [look, setLook] = useState<Appearance>(initial?.look ?? DEFAULT_APPEARANCE);
  const [tailoring, setTailoring] = useState(() => remoteTailoring(initial?.tailoring));
  const shownTailoring = useRef(initial?.tailoring);
  const lookShown = useRef<Appearance | null | undefined>(initial?.look);

  useFrame(({ camera }, rawDelta) => {
    const target = remotes.current.get(id);
    if (!target || !group.current) return;
    const cast = target.rod;
    const active = Boolean(
      cast &&
        Math.hypot(target.x - cast.x, target.z - cast.z) < 0.9 &&
        Date.now() < (cast.cue.reelAt ? cast.cue.reelAt + 950 : cast.cue.endAt + 650),
    );

    if (active !== rodShown.current) {
      rodShown.current = active;
      if (active) fishing.current.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setHoldingRod(active);
    }
    const dt = Math.min(rawDelta, 0.05);
    const pose = movement.sample(target, performance.now());

    const beforeX = pos.current.x;
    const beforeZ = pos.current.z;
    pos.current.x = pose.x;
    pos.current.z = pose.z;
    // Use the reported height when the server relays it (jumps, the climb);
    // otherwise stand on whatever is underfoot
    let targetY = pose.y;
    if (targetY === undefined) {
      const key = course ? null : keyAt(pos.current.x, pos.current.z, keys);
      targetY = key ? CASE_H + key.height - PRESS_DEPTH : 0;
    }
    const beforeY = pos.current.y;
    const riding = pose.ride === car.trip.startedAt;
    pos.current.y = riding ? car.y : pose.y ?? THREE.MathUtils.lerp(beforeY, targetY, 1 - Math.exp(-dt * 18));

    if (active && cast) {
      const point = cast.cue.target;
      const dx = (point?.x ?? pos.current.x) - pos.current.x;
      const dz = (point?.z ?? pos.current.z) - pos.current.z;
      const sin = Math.sin(pose.h), cos = Math.cos(pose.h);
      const water = point ? waterLevelAt(point.x, point.z) ?? SEA.level : SEA.level;
      Object.assign(fishing.current, cast.cue, {
        distance: point ? (dx * sin + dz * cos) / SCALE : HALL_CAST_LENGTH / SCALE,
        lateral: point ? (dx * cos - dz * sin) / SCALE : 0,
        waterY: (water - pos.current.y) / SCALE,
      });
    }

    const elapsed = Math.max(rawDelta, 1e-3);
    const speed = movement.reset ? 0 : Math.hypot(pose.x - beforeX, pose.z - beforeZ) / elapsed;
    const m = motion.current;
    stepGait(m, dt, speed);
    // rising fast reads as a jump (their pet spouts stars, like mine)
    const stretch = THREE.MathUtils.clamp((pos.current.y - beforeY) / elapsed / 7.5, -.4, 1);
    m.stretch = movement.reset || riding ? 0 : THREE.MathUtils.damp(m.stretch, stretch, 17, dt);

    group.current.position.copy(pos.current);
    group.current.rotation.y = pose.h;
    const distance = camera.position.distanceTo(pos.current);
    // Scale both thresholds with the lens so the switch happens at a similar
    // screen size in the hall and the keep. The gap prevents flicker.
    const reduce = distanceLod && distance > (distant ? 20 : 22) * camera.zoom;
    if (reduce !== distant) setDistant(reduce);
    if (tag.current) {
      const far = THREE.MathUtils.smoothstep(distance, TAG_NEAR, TAG_FAR);
      tag.current.opacity = 1 - far * (1 - TAG_MIN_OPACITY);
    }
    m.emote = target.e ?? null;
    if (m.emote !== emoteShown.current) {
      emoteShown.current = m.emote;
      setEmote(emoteShown.current);
    }
    // every position update carries a fresh copy of the look: compare by value, then
    // remember this copy so the next frames short-circuit on reference
    const next = target.tailoring;
    const previous = shownTailoring.current;
    if (next !== previous) {
      shownTailoring.current = next;
      if (next?.garment !== previous?.garment || next?.headwear !== previous?.headwear || next?.trinket !== previous?.trinket) {
        setTailoring(remoteTailoring(next));
      }
    }
    if (target.look !== lookShown.current) {
      const previousLook = lookShown.current ?? DEFAULT_APPEARANCE;
      const nextLook = target.look ?? DEFAULT_APPEARANCE;
      lookShown.current = target.look;
      if (
        nextLook.body !== previousLook.body || nextLook.face !== previousLook.face ||
        nextLook.hat !== previousLook.hat || nextLook.accessory !== previousLook.accessory ||
        nextLook.pet !== previousLook.pet
      ) setLook(nextLook);
    }
  });

  const labelLift = crownLabelLift(look.hat, tailoring);
  return (
    <group ref={group}>
      <KordiModel distant={distanceLod && distant} fishing={holdingRod?fishing:undefined} motion={motion} scale={SCALE} appearance={look} tailoring={tailoring} glow={glow} />
      {/* name tag floats above the head and always faces the camera */}
      <sprite position={[0, 2.78 + labelLift, 0]} scale={[0.40 * aspect, 0.40, 1]}>
        <spriteMaterial ref={tag} map={texture} toneMapped={false} transparent depthWrite={false} />
      </sprite>
      {/* keyed by emote so each new one pops in */}
      {emote ? <EmoteBubble key={emote} emote={emote} offsetY={3.15 + labelLift} /> : null}
    </group>
  );
}
