import { Canvas } from "@react-three/fiber";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Vector3 } from "three";
import { Villagers } from "./villagers";

const visitors = {
  광장: new Vector3(0, 0, 2),
  루미: new Vector3(-4.05, 0, -3.28),
  모아: new Vector3(4, 0, -3),
};

function Visit() {
  const [player, setPlayer] = useState(visitors.광장);
  return (
    <div className="mx-auto max-w-5xl">
      <div className="aspect-[2/1] overflow-hidden rounded-lg">
        <Canvas
          shadows flat
          camera={{ position: [-1, 5, 12.5], fov: 27 }}
          onCreated={({ camera }) => camera.lookAt(-0.4, 1.5, -4)}
        >
          <color attach="background" args={["#d4dac5"]} />
          <hemisphereLight args={["#fffaf6", "#ffebde", 1.9]} />
          <directionalLight position={[-3, 9, 3]} intensity={2.1} castShadow
            shadow-mapSize={[1024, 1024]} shadow-normalBias={0.018}
            shadow-camera-top={9} shadow-camera-left={-9} shadow-camera-right={9} />
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[500, 500]} />
            <meshStandardMaterial color="#b7cca2" />
          </mesh>
          <Villagers player={player} />
        </Canvas>
      </div>
      <div className="mt-3 flex justify-center gap-3" role="group" aria-label="방문 위치">
        {Object.entries(visitors).map(([name, point]) => (
          <button key={name} type="button" onClick={() => setPlayer(point)} aria-pressed={point === player}
            className="rounded-md border px-4 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground">
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

const meta = {
  title: "Piano world/Yeoul Village/Villagers",
  component: Visit,
} satisfies Meta<typeof Visit>;
export default meta;
export const Greetings: StoryObj<typeof meta> = {};
