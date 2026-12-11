"use client";

import { useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { headDesigns, orreryPlanets } from "./tailor-head-designs";
import {
  cometTails,
  compassNeedle,
  compassPivot,
  lanternFlame,
  ribbonPivot,
  trinketDesigns,
} from "./tailor-trinket-designs";
import { finishes, TailorSculpt, type Batch, type Point } from "./tailor-sculpt";
import { SculptMeshes, useWardrobeSculpt } from "./blender-wardrobe";

type HeadwearId = keyof typeof headDesigns;
type TrinketId = keyof typeof trinketDesigns;
type Builder = (sculpt: TailorSculpt) => void;
const cache = new Map<Builder, Batch[]>();
function batches(make: Builder) {
  const previous = cache.get(make);
  if (previous) return previous;
  const sculpt = new TailorSculpt();
  make(sculpt);
  const next = sculpt.finish();
  cache.set(make, next);
  return next;
}

function Part({ make }: { make: Builder }) {
  return (
    <group dispose={null}>
      {batches(make).map(({ geometry, finish }) => (
        <mesh key={finish} geometry={geometry} material={finishes[finish]} castShadow dispose={null} />
      ))}
    </group>
  );
}

const still = () => true;
const preference = "(prefers-reduced-motion: reduce)";
function subscribe(callback: () => void) {
  const query = window.matchMedia(preference);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const prefersStill = () => window.matchMedia(preference).matches;

type Effect = "orbit" | "flame" | "needle" | "streamer";
function MovingPart({ effect, pivot, make }: { effect: Effect; pivot: Point; make: Builder }) {
  const group = useRef<Group>(null),
    reduced = useSyncExternalStore(subscribe, prefersStill, still);
  useFrame(({ clock }) => {
    const object = group.current;
    if (!object) return;
    const t = reduced ? 0 : clock.elapsedTime;
    switch (effect) {
      case "orbit":
        object.rotation.y = t * 0.46;
        break;
      case "flame":
        object.scale.y = 1 + 0.09 * Math.sin(t * 4) + 0.045 * Math.sin(t * 7.3);
        break;
      case "needle":
        object.rotation.z = -0.45 + 0.21 * Math.sin(t * 1.05) + 0.06 * Math.sin(t * 2.2);
        break;
      case "streamer":
        object.rotation.x = 0.085 * Math.sin(t * 1.64);
        object.rotation.y = 0.1 * Math.sin(t * 1.32);
        break;
    }
  });
  return (
    <group ref={group} position={pivot}>
      <Part make={make} />
    </group>
  );
}

export function TailorHeadwear({ id }: { id: HeadwearId }) {
  const parts = useWardrobeSculpt(id);
  return (
    <>
      {parts ? <SculptMeshes parts={parts} /> : <Part make={headDesigns[id]} />}
      {id === "orrery-halo" ? <MovingPart effect="orbit" pivot={[0, 1.619, 0]} make={orreryPlanets} /> : null}
    </>
  );
}

export function TailorAccessory({ id }: { id: TrinketId }) {
  const parts = useWardrobeSculpt(id);
  return (
    <>
      {parts ? <SculptMeshes parts={parts} /> : <Part make={trinketDesigns[id]} />}
      {id === "tide-lantern" ? (
        <MovingPart effect="flame" pivot={[-0.358, 0.371, 0.385]} make={lanternFlame} />
      ) : null}
      {id === "compass-pin" ? (
        <group position={compassPivot} rotation={[0, -0.32, 0]}>
          <MovingPart effect="needle" pivot={[0, 0, 0]} make={compassNeedle} />
        </group>
      ) : null}
      {id === "comet-ribbon" ? <MovingPart effect="streamer" pivot={ribbonPivot} make={cometTails} /> : null}
    </>
  );
}
