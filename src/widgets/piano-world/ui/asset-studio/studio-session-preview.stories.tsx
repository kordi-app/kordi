import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { StudioModelPreview } from "./studio-session-preview";

const meta = {
  title: "Kordi/3D 검수실/GLB",
  component: StudioModelPreview,
  parameters: { layout: "padded" },
  args: {
    locale: "ko", modelUrl: "/world/models/workshop-toolbox.glb",
    snapshot: { label: "작업실 도구함", file: "workshop-toolbox.glb", revision: "toolbox",
      bytes: 878928, publishedAt: "2026-12-10T01:00:00Z" },
    bridge: { url: "", code: "" },
  },
} satisfies Meta<typeof StudioModelPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Lighting: Story = {
  name: "도구함 조명과 시점",
  play: async ({ canvas, userEvent }) => {
    const night = canvas.getByRole("button", { name: "야간" });
    night.focus();
    await userEvent.keyboard("{Enter}");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    const reflections = canvas.getByRole("checkbox", { name: "환경광 반사" });
    reflections.focus();
    await userEvent.keyboard(" ");
    await expect(reflections).not.toBeChecked();
    const rear = canvas.getByRole("button", { name: "후면" });
    await userEvent.click(rear);
    await expect(rear).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "Full HD 렌더" })).toBeDisabled();
  },
};

export const Fish: Story = {
  name: "정점 색상과 물고기 변형",
  args: { modelUrl: "/world/fish/models/koi.glb", snapshot: { ...meta.args.snapshot,
    label: "비단잉어", file: "koi.glb", revision: "koi", bytes: 487940 } },
};
