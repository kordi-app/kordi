import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import { expect, userEvent } from "storybook/test";
import { Vector3, type InstancedMesh } from "three";
import { oceanShadowPose, schoolRevision } from "../../fishing-water";
import { applyFishing, emptyFishingLedger } from "../../lib/neon-fishing";
import { synchronizeWorld, worldNow } from "../../world-clock";
import { FishingShadows, updateSchool } from "./shadows";

// Three followers. The next draw cannot live here, so the cell will be empty.
const at = 1797952500000;
const pier = new Vector3(-4, 0, 55);
const initial = updateSchool({ x: Infinity, z: Infinity, school: -1, shadows: [] }, pier, "front", schoolRevision(at), at);
const school = initial.shadows.find(f => f.key === "-2:13")!;
const phases = new Set([school.phase, ...school.followers!.map(m => m.phase)].map(Math.fround));

function WatchSchool({ report }: { report: (count: number) => void }) {
  const last = useRef(-1);
  useFrame(({ camera, scene }) => {
    const pose = oceanShadowPose(school, worldNow(), school.water, { x: 0, z: 0, facing: 0 });
    camera.position.set(pose.x, 8, pose.z);
    const mesh = scene.getObjectByName("fish-shadows") as InstancedMesh | undefined;
    if (!mesh) return;
    const ids = mesh.geometry.getAttribute("fishPhase");
    let count = 0;
    for (let i = 0; i < mesh.count; i++) if (phases.has(ids.getX(i))) count++;
    if (last.current === count) return;
    last.current = count;
    report(count);
  });
  return null;
}

function FlyingFish() {
  const [ledger, setLedger] = useState(emptyFishingLedger);
  const [count, setCount] = useState(0);
  function reel() {
    const now = Date.now();
    const cast = { site: "front", fish: school.species, shadow: school.key, id: "line", target: school,
      bite: now - 300, end: now + 800 } as const;
    setLedger(applyFishing({ ...ledger, cast }, { type: "reel", site: "front", id: cast.id, at: now }).ledger);
  }
  return (
    <div className="mx-auto grid max-w-xl grid-cols-1 gap-3">
      <div className="min-w-0" style={{ height: 460 }}>
        <Canvas orthographic camera={{ zoom: 110, rotation: [-Math.PI / 2, 0, 0] }}>
          <color attach="background" args={["#85d3df"]} />
          <FishingShadows position={pier} collection={ledger} />
          <WatchSchool report={setCount} />
        </Canvas>
      </div>
      <output>날치 무리 {count}마리 · 어망 {ledger.basket.flyingfish}마리</output>
      <button type="button" className="rounded border p-2" onClick={reel} disabled={count !== 4}>날치 한 마리 낚기</button>
    </div>
  );
}

const meta = {
  title: "Piano world/Fishing/School",
  component: FlyingFish,
  beforeEach: () => {
    const local = Date.now();
    const offset = local - worldNow(local);
    synchronizeWorld(at);
    return () => synchronizeWorld(Date.now() - offset);
  },
} satisfies Meta<typeof FlyingFish>;
export default meta;

export const BeforeCatch: StoryObj<typeof meta> = {};

export const AfterCatch: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("날치 무리 4마리 · 어망 0마리", {}, { timeout: 8000 })).toBeVisible();
    canvas.getByRole("button").focus();
    await userEvent.keyboard("{Enter}");
    await expect(await canvas.findByText("날치 무리 3마리 · 어망 1마리")).toBeVisible();
  },
};
