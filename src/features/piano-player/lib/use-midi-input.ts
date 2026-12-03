"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { MidiDeviceInfo } from "../model/types";

const CC_SUSTAIN_PEDAL = 64;
type MidiAccessState = "ready" | "disconnected" | "denied" | "error";

const NO_MIDI_INPUTS: MIDIInput[] = [];

interface UseMidiInputOptions {
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onSustainChange?: (on: boolean) => void;
  enabled?: boolean;
}

export function useMidiInput({
  onNoteOn,
  onNoteOff,
  onSustainChange,
  enabled = true,
}: UseMidiInputOptions) {
  const [accessState, setAccessState] = useState<MidiAccessState | null>(null);
  const [inputs, setInputs] = useState<MIDIInput[]>(NO_MIDI_INPUTS);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const reportNoteOn = useEffectEvent((midi: number, velocity: number) =>
    onNoteOn(midi, velocity),
  );
  const reportNoteOff = useEffectEvent((midi: number) => onNoteOff(midi));
  const reportSustainChange = useEffectEvent((on: boolean) =>
    onSustainChange?.(on),
  );

  const availableInputs = enabled ? inputs : NO_MIDI_INPUTS;
  const input = availableInputs.find(({ id }) => id === selectedDeviceId) ?? availableInputs[0];
  const devices: MidiDeviceInfo[] = availableInputs.map(({ id, name, manufacturer, state }) => ({
    id,
    name: name ?? "Unknown Device",
    manufacturer: manufacturer ?? "Unknown",
    state,
  }));

  useEffect(() => {
    if (!enabled || !navigator.requestMIDIAccess) return;

    const subscription = new AbortController();
    navigator.requestMIDIAccess().then((access) => {
      if (subscription.signal.aborted) return;

      let hadDevice = false;
      const updateInputs = () => {
        const connected = Array.from(access.inputs.values()).filter((port) => port.state === "connected");
        hadDevice ||= connected.length > 0;
        setAccessState(hadDevice && connected.length === 0 ? "disconnected" : "ready");
        setInputs(connected);
        setSelectedDeviceId((previous) =>
          connected.some(({ id }) => id === previous) ? previous : (connected[0]?.id ?? null),
        );
      };
      access.addEventListener("statechange", updateInputs, { signal: subscription.signal });
      updateInputs();
    }).catch((error: unknown) => {
      if (subscription.signal.aborted) return;
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      setAccessState(denied ? "denied" : "error");
    });

    return () => {
      subscription.abort();
      setAccessState(null);
      setInputs(NO_MIDI_INPUTS);
    };
  }, [enabled]);

  useEffect(() => {
    if (!input) return;

    const heldNotes = new Set<number>();
    let pedalHeld = false;

    function handleMessage(e: MIDIMessageEvent) {
      if (!e.data || e.data.length < 3) return;
      const [status, data1, data2] = e.data;
      const command = status & 0xf0;

      if (command === 0x90 && data2 > 0) {
        heldNotes.add(data1);
        reportNoteOn(data1, data2 / 127);
      } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
        heldNotes.delete(data1);
        reportNoteOff(data1);
      } else if (command === 0xb0 && data1 === CC_SUSTAIN_PEDAL) {
        pedalHeld = data2 >= 64;
        reportSustainChange(pedalHeld);
      }
    }

    input.onmidimessage = handleMessage;

    return () => {
      input.onmidimessage = null;
      // A disconnected keyboard cannot send its final note-off or pedal-up.
      if (pedalHeld) reportSustainChange(false);
      for (const note of heldNotes) reportNoteOff(note);
    };
  }, [input]);

  const status: MidiAccessState | "idle" | "searching" = !enabled ? "idle" : accessState ?? "searching";
  return {
    status,
    devices,
    selectedDeviceId: input?.id ?? null,
    selectDevice: setSelectedDeviceId,
  };
}
