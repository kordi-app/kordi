import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useMessages } from "next-intl";
import { expect, fn, userEvent, within } from "storybook/test";
import { FrameMetrics } from "../frame/frame-metrics";
import { PerformanceView } from "./performance-panel";

function example(spike: boolean) {
  const metrics = new FrameMetrics();
  metrics.setGpu(spike, spike ? 4.5 : null);
  let now = 0;
  for (let i = 0; i < 121; i++) {
    now += i === 85 && spike ? 65 : 16.67;
    metrics.frame(now, "hall", "high", {
      calls: 142, triangles: 601120, cpuMs: 3.2, players: 4, dpr: 1.75, x: 0, y: 0, z: 5, yaw: 20,
    });
  }
  return metrics.snapshot();
}

function Preview(args: Omit<React.ComponentProps<typeof PerformanceView>, "regions">) {
  const { home } = useMessages();
  return <div className="relative h-[36rem] bg-muted"><PerformanceView {...args} regions={home.world.regions} /></div>;
}

const meta = {
  title: "Piano world/HUD/Performance",
  component: Preview,
  args: { stats: example(true), region: "hall", onClear: fn(), onCapture: fn(), onClose: fn() },
} satisfies Meta<typeof Preview>;
export default meta;

export const Spike: StoryObj<typeof meta> = {
  play: async ({ canvasElement, args }) => {
    const panel = within(canvasElement);
    const summary = panel.getByText(/끊김 기록|Frame spikes/);
    await userEvent.click(summary);
    await expect(panel.getByRole("button", { name: /JSON/ })).toBeEnabled();
    await userEvent.click(panel.getByRole("button", { name: /초기화|Reset/ }));
    await expect(args.onClear).toHaveBeenCalled();
  },
};

export const NoGpuTimer: StoryObj<typeof meta> = { args: { stats: example(false) } };
