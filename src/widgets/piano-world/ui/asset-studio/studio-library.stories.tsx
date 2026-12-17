import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { StudioLibrary } from "./studio-library";

const meta = {
  title: "Kordi/3D 검수실/에셋 라이브러리",
  component: StudioLibrary,
  parameters: { layout: "fullscreen" },
  args: {
    locale: "ko", bridge: { url: "", code: "" },
    initial: { build: "storybook", revision: "preview", regions: { ko: {}, en: {} }, entries: [
      { id: "koi", path: "fish/models/koi.glb", category: "fish", ko: "비단잉어", en: "Koi", poster: "fish/koi.webp",
        bytes: 487940, triangles: 12574, revision: "a6f13e1d3999fed8" },
      { id: "piano-tabby", path: "models/piano-tabby.glb", category: "world", ko: "피아노 고양이", en: "Piano tabby",
        bytes: 1608576, triangles: 41828, revision: "bc740fb776085da8" },
      { id: "beret", path: "wardrobe/beret.glb", category: "wardrobe", ko: "베레모", en: "Beret", poster: "wardrobe/icons/beret.webp",
        bytes: 160376, triangles: 6376, revision: "a6d52b2c0447d261" },
    ] },
  },
} satisfies Meta<typeof StudioLibrary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Selection: Story = {
  name: "다른 분류에서도 선택 유지",
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox"), "Koi");
    const select = canvas.getByRole("checkbox", { name: /검색 결과 전체 선택/ });
    select.focus();
    await userEvent.keyboard(" ");
    await expect(canvas.getByRole("checkbox", { name: "비단잉어 선택" })).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: /1 MiB 이상/ }));
    await expect(canvas.getByRole("button", { name: "피아노 고양이 열기" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "선택 렌더 (1)" })).toBeEnabled();
  },
};

export const Preview: Story = {
  name: "서랍에서 연속 검수",
  play: async ({ canvas, userEvent }) => {
    const first = canvas.getByRole("button", { name: "베레모 열기" });
    first.focus();
    await userEvent.keyboard("{Enter}");
    const panel = await canvas.findByRole("dialog", { name: "베레모" });
    await expect(panel).toHaveAttribute("data-slot", "sheet-content");
    await userEvent.keyboard("{ArrowRight}");
    await expect(await canvas.findByRole("dialog", { name: "비단잉어" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "전체화면" }));
    await expect(panel).toHaveAttribute("aria-modal", "true");
    await userEvent.keyboard("{Escape}");
    await expect(panel).toHaveAttribute("data-expanded", "false");
  },
};
