import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useTranslations } from "next-intl";
import { expect, fn, screen, within } from "storybook/test";
import { WARP_STONES, type WarpStoneId } from "../engine/island";
import { WarpPanel } from "./interaction-panels";

function WarpDemo({ awake, ...props }: Omit<React.ComponentProps<typeof WarpPanel>, "copy" | "awake"> & { awake: WarpStoneId[] }) {
  const t = useTranslations("home.world");
  return (
    <WarpPanel
      {...props}
      awake={new Set(awake)}
      copy={{
        warpTitle: t("warpTitle"),
        warpStones: t.raw("warpStones"),
        warpHere: t("warpHere"),
        warpAsleep: t("warpAsleep"),
        close: t("close"),
      }}
    />
  );
}

const meta = {
  title: "Piano world/Warp stones",
  component: WarpDemo,
  args: {
    from: "plaza",
    awake: ["plaza", "drums"],
    onClose: fn(),
    onWarp: fn(),
  },
} satisfies Meta<typeof WarpDemo>;
export default meta;

export const LockedAndDiscovered: StoryObj<typeof meta> = {
  play: async ({ args, userEvent }) => {
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("button", { current: "location" })).toBeDisabled();
    await expect(dialog.getAllByRole("button", { name: /아직 찾지 못했어요|Not found yet/ })).toHaveLength(2);
    await userEvent.click(dialog.getByRole("button", { name: /드럼 계곡|Drum Valley/ }));
    await expect(args.onWarp).toHaveBeenCalledWith("drums");
  },
};

export const FirstDiscovery: StoryObj<typeof meta> = {
  args: { awake: ["plaza"] },
};

export const AllDiscovered: StoryObj<typeof meta> = {
  args: { from: "tower", awake: WARP_STONES.map(({ id }) => id) },
};
