import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, fn, screen } from "storybook/test";
import { Button } from "@/shared/ui/button";
import { MidiStatus } from "./midi-status";

const meta = {
  title: "Widgets/PianoKeyboard/MidiStatus",
  component: MidiStatus,
  tags: ["autodocs"],
  args: { midiName: undefined, fallback: "MIDI 장치 없음", inline: false },
} satisfies Meta<typeof MidiStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Disconnected: Story = {};

export const Connected: Story = { args: { midiName: "Roland FP-30X" } };

/** More than one device — the pill turns into a device selector. */
export const MultipleDevices: Story = {
  args: {
    midiName: "Roland FP-30X",
    devices: [
      { id: "fp30x", name: "Roland FP-30X" },
      { id: "keystep", name: "Arturia KeyStep 37" },
      { id: "mpk", name: "AKAI MPK mini" },
    ],
    selectedDeviceId: "fp30x",
    onSelectDevice: fn(),
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /MIDI 장치/ }));
    await expect(screen.getByRole("menuitemradio", { name: "Roland FP-30X" })).toBeChecked();
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Arturia KeyStep 37" }));
    await expect(args.onSelectDevice).toHaveBeenCalledWith("keystep");
  },
};

/** Just the pill, without the right-aligned row wrapper. */
export const Inline: Story = { args: { midiName: "Yamaha P-125", inline: true } };

export const ConnectionTransition: Story = {
  render: function ConnectionTransition(args) {
    const [connected, setConnected] = useState(false);
    return (
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => setConnected((value) => !value)}>
          {connected ? "연결 끊기" : "연결하기"}
        </Button>
        <MidiStatus {...args} inline midiName={connected ? "Roland FP-30X" : undefined} />
      </div>
    );
  },
  play: async ({ canvas, userEvent }) => {
    const status = canvas.getByRole("status");
    await expect(status).toHaveTextContent("MIDI 장치 없음");
    await userEvent.click(canvas.getByRole("button", { name: "연결하기" }));
    await expect(status).toHaveTextContent("Roland FP-30X");
    await userEvent.click(canvas.getByRole("button", { name: "연결 끊기" }));
    await expect(status).toHaveTextContent("MIDI 장치 없음");
  },
};

export const Searching: Story = { args: { status: "searching" } };

export const PermissionBlocked: Story = { args: { status: "denied" } };

export const ConnectionLost: Story = { args: { status: "disconnected" } };
