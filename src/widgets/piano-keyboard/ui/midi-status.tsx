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

  const selectedDevice = showSelector ? devices.find(device => device.id === selectedDeviceId) ?? devices[0] : undefined;
  const label = selectedDevice?.name ?? midiName ?? idleLabel;
  const pill = (
    <div className="min-w-0">
      <div role="status" className={cn(showSelector ? "sr-only" : PILL, !connected && "text-muted-foreground")}>
        {showSelector ? null : dot}
        <span key={label} data-motion="status-text" className={cn("inline-block", connected && "font-medium")}>
          {selectedDevice ? t("midi.connected", { name: label }) : label}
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
            <DropdownMenuRadioGroup value={selectedDevice?.id} onValueChange={(id: string) => onSelectDevice(id)}>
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

  if (inline) return pill;

  return <div className="mb-2 flex w-full max-w-4xl justify-end">{pill}</div>;
}
