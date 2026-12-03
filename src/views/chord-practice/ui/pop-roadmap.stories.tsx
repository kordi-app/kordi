import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import type { PopStep } from "@kordi/practice/pop-roadmap";
import { usePianoInput } from "@/features/piano-player";
import { PopRoadmap } from "./pop-roadmap";

function example(done: PopStep[], resume = false) {
  const store = { read: async () => done, complete: async () => {} };
  return function Example() {
    return <PopRoadmap resume={resume} piano={usePianoInput()} store={store} quickAction={null} libraryAction={null} />;
  };
}

export default { title: "Views/Chord practice/Pop roadmap", component: PopRoadmap } satisfies Meta<typeof PopRoadmap>;
export const FirstVisit: StoryObj = {
  render: example([]),
  play: async ({ canvas, userEvent }) => {
    const start = await canvas.findByRole("button", { name: "첫 레슨 시작" });
    start.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("heading", { name: "C와 Am 짚기" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "로드맵으로" }));
    await expect(canvas.getByRole("heading", { name: "코드 연습" })).toHaveFocus();
  },
};
export const Returning: StoryObj = { render: example(["popshape"]) };
export const FourChordPreparation: StoryObj = { render: example(["popshape", "poppulse", "popchart"], true) };
export const Complete: StoryObj = { render: example(["popshape", "poppulse", "popchart", "popfg"]) };
