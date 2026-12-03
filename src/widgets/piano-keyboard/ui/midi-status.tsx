"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import type { usePianoInput } from "@/features/piano-player";
import { cn } from "@/shared/lib/utils";

// Browser capability is stable for the lifetime of a page.
const subscribeToMidiSupport = () => () => {};
const midiSupported = () => "requestMIDIAccess" in navigator;
const assumeMidiSupported = () => true;

interface MidiDeviceOption {
  id: string;
  name: string;
}

interface MidiStatusProps {
  midiName: string | undefined;
  fallback: string;
  status?: ReturnType<typeof usePianoInput>["midi"]["status"];
  devices?: MidiDeviceOption[];
  selectedDeviceId?: string | null;
  onSelectDevice?: (id: string) => void;
  /**
   * Inline renders just the pill, for callers that place it in their own
   * toolbar. The default wraps it in a right-aligned row.
   */
  inline?: boolean;
}

const PILL =
  "flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-foreground";

/** Connection indicator. Green only when a device is live — the one place the success colour means "online". */
export function MidiStatus({
  midiName,
  fallback,
  status,
  devices,
  selectedDeviceId,
  onSelectDevice,
  inline = false,
}: MidiStatusProps) {
  const t = useTranslations();
  // "no device" would send people hunting for a cable when the browser is the problem
  const supportsMidi = useSyncExternalStore(subscribeToMidiSupport, midiSupported, assumeMidiSupported);
  const idleLabel = !supportsMidi ? t("midi.unsupported")
    : status && status !== "ready" ? t(`midi.${status}`)
    : fallback;
  const showSelector =
    devices && devices.length > 1 && onSelectDevice !== undefined;
  const connected = Boolean(midiName) || Boolean(showSelector);

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        connected ? "bg-success" : "bg-foreground/25",
      )}
    />
  );

  const label = midiName ?? idleLabel;
  const pill = (
    <div className="min-w-0">
      <div role="status" className={cn(showSelector ? "sr-only" : PILL, !connected && "text-muted-foreground")}>
        {showSelector ? null : dot}
        <span key={label} data-motion="status-text" className={cn("inline-block", connected && "font-medium")}>
          {showSelector && midiName ? t("midi.connected", { name: midiName }) : label}
        </span>
      </div>
      {showSelector ? (
        <label className={cn(PILL, "max-w-full")}>
          {dot}
          <select
            value={selectedDeviceId ?? ""}
            onChange={(e) => onSelectDevice(e.target.value)}
            className="min-w-0 cursor-pointer rounded bg-transparent font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={t("a11y.midiDevice")}
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );

  if (inline) return pill;

  return <div className="mb-2 flex w-full max-w-4xl justify-end">{pill}</div>;
}
