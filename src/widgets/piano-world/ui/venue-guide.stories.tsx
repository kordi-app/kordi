import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, screen } from "storybook/test";
import { Vector3 } from "three";
import { ECHO_ALCOVE, JAZZ_SPOTS, NEON_SEQUENCE } from "../engine/venue-play";
import { VenueGuide } from "./venue-guide";

const meta = {
  title: "Piano world/Venue hints",
  component: VenueGuide,
} satisfies Meta<typeof VenueGuide>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SidewalkLoop: Story = {
  args: { region: "neon", position: new Vector3(NEON_SEQUENCE.x, 0, NEON_SEQUENCE.z) },
  play: async () => {
    await expect(await screen.findByRole("status")).toHaveTextContent(/박자|beat/i);
  },
};
export const CathedralEcho: Story = { args: { region: "cathedral", position: new Vector3(ECHO_ALCOVE.x, 0, ECHO_ALCOVE.z) } };
export const JazzMix: Story = { args: { region: "lounge", position: new Vector3(JAZZ_SPOTS[0].x, 0, JAZZ_SPOTS[0].z) } };
