"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import type { usePianoInput } from "@/features/piano-player";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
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
  midi: {
    status: ReturnType<typeof usePianoInput>["midi"]["status"];
    connect?: () => void;
    devices: readonly MidiDeviceOption[];
    selectedDeviceId: string | null;
    selectDevice: (id: string) => void;
  };
  fallback: string;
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
  midi: { status, devices, selectedDeviceId, selectDevice, connect },
  fallback,
  inline = false,
}: MidiStatusProps) {
  const t = useTranslations();
  // "no device" would send people hunting for a cable when the browser is the problem
  const supportsMidi = useSyncExternalStore(subscribeToMidiSupport, midiSupported, assumeMidiSupported);
  const idleLabel = !supportsMidi ? t("midi.unsupported")
    : status !== "ready" ? t(`midi.${status}`)
    : fallback;
  const showSelector = devices.length > 1;
  const selectedDevice = devices.find(device => device.id === selectedDeviceId) ?? devices[0];
  const connected = Boolean(selectedDevice);

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        connected ? "bg-success" : "bg-foreground/25",
      )}
    />
  );

  const label = selectedDevice?.name ?? idleLabel;
  const pill = (
    <div className="min-w-0 max-w-full">
      <div role="status" className={cn(showSelector ? "sr-only" : PILL, !connected && "text-muted-foreground")}>
        {showSelector ? null : dot}
        <span key={label} data-motion="status-text" className={cn("min-w-0 wrap-anywhere", connected && "font-medium")}>
          {showSelector ? t("midi.connected", { name: label }) : label}
        </span>
      </div>
      {showSelector ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${t("a11y.midiDevice")}, ${label}`}
            className={cn(PILL, "max-w-full cursor-pointer hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
            {dot}<span className="truncate font-medium">{label}</span>
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label={t("a11y.midiDevice")}>
            <DropdownMenuRadioGroup value={selectedDevice?.id} onValueChange={selectDevice}>
              {devices.map(device => (
                <DropdownMenuRadioItem key={device.id} value={device.id} className="min-h-9 pointer-coarse:min-h-11">
                  {device.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );

  const control = supportsMidi && status === "idle" && connect ? (
    <button type="button" onClick={connect} className={cn(PILL, "min-h-11 hover:bg-muted")}>{t("midi.connect")}</button>
  ) : pill;
  if (inline) return control;

  return <div className="mb-2 flex w-full max-w-4xl justify-end">{control}</div>;
}
