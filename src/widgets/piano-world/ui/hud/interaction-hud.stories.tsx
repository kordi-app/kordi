import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useMessages } from "next-intl";
import { expect, fn, userEvent } from "storybook/test";
import { hallFishingDefault } from "../../engine/hall-shore";
import { SEA } from "../../engine/water";
import { InteractPrompt } from "./interaction-hud";

function BeachPrompt({ heading, onInteract }: {
  heading: number;
  onInteract: React.ComponentProps<typeof InteractPrompt>["onInteract"];
}) {
  const { home } = useMessages();
  const cast = hallFishingDefault(32, SEA.zMax - 2, heading);
  return <InteractPrompt nearby={cast?.site === "front" ? "hallFrontFishing" : null}
    onInteract={onInteract} copy={home.world} />;
}

const meta = {
  title: "Piano world/HUD/Beach fishing",
  component: BeachPrompt,
  args: { heading: Math.PI / 2, onInteract: fn() },
} satisfies Meta<typeof BeachPrompt>;
export default meta;

export const WalkingAlongShore: StoryObj<typeof meta> = {
  play: async ({ canvas, args }) => {
    const prompt = canvas.getByRole("button", { name: /피아노 앞바다 낚시|Fish at Piano Beach/i });
    await expect(prompt).toHaveAttribute("aria-keyshortcuts", "E");
    prompt.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onInteract).toHaveBeenCalledWith("hallFrontFishing");
  },
};
