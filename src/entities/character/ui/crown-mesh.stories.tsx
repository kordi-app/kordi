import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor } from "storybook/test";
import { Canvas } from "@react-three/fiber";
import type { Mesh, Scene } from "three";
import { CrownMesh } from "./crown-mesh";

type Kind = NonNullable<ComponentProps<typeof CrownMesh>["kind"]>;
const KINDS: Kind[] = ["gold", "star", "flame"];
const scenes = new WeakMap<HTMLCanvasElement, Scene>();

function Preview({ kind }: { kind?: Kind }) {
  return (
    <div className="aspect-square w-full max-w-[280px] rounded-2xl border border-border bg-slate-900">
      <Canvas camera={{ position: [0, 0.55, 1], fov: 40 }} onCreated={({ camera, gl, scene }) => {
        camera.lookAt(0, 0.08, 0);
        scenes.set(gl.domElement, scene);
      }}>
        <hemisphereLight args={["#ffffff", "#444466", 1.4]} />
        <directionalLight position={[1.5, 3, 2]} intensity={2.2} />
        <CrownMesh kind={kind} />
      </Canvas>
    </div>
  );
}

const meta = {
  title: "Entities/Character/CrownMesh",
  component: CrownMesh,
  tags: ["autodocs"],
  args: { kind: "gold" },
  argTypes: { kind: { control: "inline-radio", options: KINDS } },
  render: (args) => <Preview {...args} />,
} satisfies Meta<typeof CrownMesh>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gold: Story = {};
export const Star: Story = { args: { kind: "star" } };
export const Flame: Story = { args: { kind: "flame" } };

function Switcher() {
  const [kind, setKind] = useState<Kind>("star");
  return <>
    <Preview kind={kind} />
    <div className="mt-3 flex gap-3">
      {KINDS.map((variant) => (
        <button type="button" key={variant} aria-pressed={variant === kind} onClick={() => setKind(variant)}>{variant}</button>
      ))}
    </div>
  </>;
}

/** Change the equipped crown on the same mounted model, just as the item bag does. */
export const Switching: Story = {
  render: () => <Switcher />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    for (const kind of ["star", "gold", "star", "flame", "star"] as const) {
      await userEvent.click(canvas.getByRole("button", { name: kind }));
      await waitFor(() => {
        const element = canvasElement.querySelector("canvas");
        const scene = element && scenes.get(element);
        if (kind === "flame") {
          const fire = scene?.getObjectByName("crown-flames");
          expect(fire && "count" in fire && fire.count).toBe(5);
          return;
        }
        const expectedShape = kind === "star" ? "ExtrudeGeometry" : "ConeGeometry";
        let visiblePoints = 0;
        scene?.traverse((object) => {
          const mesh = object as Mesh;
          if (mesh.isMesh && mesh.geometry.type === expectedShape && mesh.geometry.getAttribute("position")?.count > 0) visiblePoints++;
        });
        expect(visiblePoints).toBe(5);
      });
    }
  },
};
