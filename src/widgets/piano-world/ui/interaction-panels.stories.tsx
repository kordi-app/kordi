import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WarpPanel } from "./interaction-panels";

const meta = {
  title: "Piano world/Warp stones",
  component: WarpPanel,
  decorators: [(Story) => <div className="relative min-h-96"><Story /></div>],
  args: {
    from: "plaza",
    awake: new Set(["plaza", "drums"]),
    copy: {
      warpTitle: "워프석",
      warpStones: { plaza: "광장", drums: "드럼 마당", tower: "종탑", pipes: "파이프 숲", falls: "폭포" },
      warpHere: "지금 여기",
      warpAsleep: "아직 찾지 못했어요",
      close: "닫기",
    },
    onClose: () => {},
    onWarp: () => {},
  },
} satisfies Meta<typeof WarpPanel>;
export default meta;

export const LockedAndDiscovered: StoryObj<typeof meta> = {};
