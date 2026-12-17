import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Vector3, type Group } from "three";
import { IDLE_ROD, type FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { planEncounter, SPLASH_MS } from "../../lib/fishing-encounter";
import { FISH } from "../../lib/fishing-catalog";
import { SHADOW_PROFILES } from "../../fishing-water";
import { synchronizeWorld, worldNow } from "../../world-clock";
import { useWorldMotion } from "../hooks/use-world-motion";
import { FishingShadows } from "./shadows";

// Revisit the same hammerhead beside the front pier on three parts of its route.
const cases = {
  turn: { at: 1796713305600, x: 1, z: 61, cast: false },
  side: { at: 1796713264600, x: 15.535357264832802, z: 64.28900980772646, cast: true },
  behind: { at: 1796713285600, x: 11.008300535420604, z: 62.22051012047051, cast: true },
};
type Scene = keyof typeof cases;

function Playback({ scene }: { scene: Scene }) {
  const { at, x, z, cast } = cases[scene];
  const [position] = useState(() => new Vector3(x, .067, z));
  const marker = useRef<Group>(null);
  const motion = useWorldMotion();
  const fishing = useRef<FishingMotion>({ ...IDLE_ROD, waterY: 0, distance: 0, reduced: motion.matches });
  useEffect(() => {
    const now = Date.now();
    const offset = now - worldNow(now);
    synchronizeWorld(at);
    if (cast) {
      const target = { x, z };
      const line = planEncounter("front", target, at, "basic", false, {}, 0, false, isFishingWater.bind(null, false), () => .6);
      const fish = line.fish!;
      fishing.current = {
        ...fishing.current, castAt: now, target, lure: line.lure, lureKey: line.shadow, lureProfile: SHADOW_PROFILES[fish],
        encounter: { ...line.encounter, school: line.school, motion: FISH[fish].motion, minShore: FISH[fish].minShore },
        biteAt: now + line.bite - at, endAt: now + line.end - at,
      };
    }
    return () => synchronizeWorld(Date.now() - offset);
  }, [at, x, z, cast]);
  useFrame(({ camera }) => {
    fishing.current.reduced = motion.matches;
    camera.position.set(x, 8, z);
    if (marker.current) marker.current.visible = cast && Date.now() > fishing.current.castAt + SPLASH_MS;
  });
  return <>
    <group ref={marker} position={[x, .25, z]}>
      <mesh><sphereGeometry args={[.104, 24, 12]} /><meshBasicMaterial color="#fbfaf5" /></mesh>
      <mesh position-y={.07}><sphereGeometry args={[.079, 24, 12]} /><meshBasicMaterial color="#ff5329" /></mesh>
    </group>
    <FishingShadows position={position} fishing={fishing} />
  </>;
}

function TurnDemo() {
  const [run, setRun] = useState({ scene: "side" as Scene, take: 0 });
  return <div className="mx-auto max-w-3xl">
    <div style={{ height: 496 }}>
      <Canvas orthographic flat camera={{ zoom: 58, rotation: [-Math.PI / 2, 0, 0] }}>
        <color attach="background" args={["#66bad1"]} />
        <Playback key={run.take} scene={run.scene} />
      </Canvas>
    </div>
    <div className="flex gap-3 pt-3">
      {(["side", "behind", "turn"] as const).map(scene => <button key={scene} type="button"
        className="rounded border p-2" aria-pressed={run.scene === scene}
        onClick={() => setRun({ scene, take: run.take + 1 })}>
        {{ side: "옆에 던지기", behind: "뒤에 던지기", turn: "방향 전환" }[scene]}
      </button>)}
    </div>
  </div>;
}
const meta = { title: "Piano world/Fishing/Hammerhead", component: TurnDemo } satisfies Meta<typeof TurnDemo>;
export default meta;
export const Turns: StoryObj<typeof meta> = {};
