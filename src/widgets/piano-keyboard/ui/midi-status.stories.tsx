import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, fn, screen } from "storybook/test";
import { Button } from "@/shared/ui/button";
import { MidiStatus } from "./midi-status";

const idle = { status: "ready" as const, devices: [], selectedDeviceId: null, selectDevice: fn() };
const roland = { id: "fp30x", name: "Roland FP-30X" };
const connectedMidi = { ...idle, devices: [roland], selectedDeviceId: roland.id };

const meta = {
  title: "Widgets/PianoKeyboard/MidiStatus",
  component: MidiStatus,
  tags: ["autodocs"],
  args: { midi: idle, fallback: "MIDI 장치 없음", inline: false },
} satisfies Meta<typeof MidiStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Disconnected: Story = {};

export const Connected: Story = { args: { midi: connectedMidi } };

/** More than one device — the pill turns into a device selector. */
export const MultipleDevices: Story = {
  args: {
    midi: {
      ...connectedMidi,
      devices: [roland, { id: "keystep", name: "Arturia KeyStep 37" }, { id: "mpk", name: "AKAI MPK mini" }],
    },
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /MIDI 장치/ }));
    await expect(screen.getByRole("menuitemradio", { name: "Roland FP-30X" })).toBeChecked();
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Arturia KeyStep 37" }));
    await expect(args.midi.selectDevice).toHaveBeenCalledWith("keystep");
  },
};

/** Just the pill, without the right-aligned row wrapper. */
export const Inline: Story = { args: { midi: connectedMidi, inline: true } };

export const ConnectionTransition: Story = {
  render: function ConnectionTransition(args) {
    const [connected, setConnected] = useState(false);
    return (
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => setConnected((value) => !value)}>
          {connected ? "연결 끊기" : "연결하기"}
        </Button>
        <MidiStatus {...args} inline midi={connected ? connectedMidi : idle} />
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

export const ConnectOnDemand: Story = { args: { midi: { ...idle, status: "idle", connect: fn() } } };

export const Searching: Story = { args: { midi: { ...idle, status: "searching" } } };

export const PermissionBlocked: Story = { args: { midi: { ...idle, status: "denied" } } };

export const ConnectionLost: Story = { args: { midi: { ...idle, status: "disconnected" } } };
