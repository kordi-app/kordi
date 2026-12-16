"use client";

import { Compass, Radio, Volume2, VolumeX, WifiOff } from "lucide-react";
import { useStoreValue, type ValueStore } from "@/shared/lib/react/value-store";
import { cn } from "@/shared/lib/utils";
import type { PianoWorldCopy } from "../copy";
import type { RegionDef } from "../../engine/regions";
import type { PresenceInfo } from "../../net/use-world-presence";
import type { AudioState } from "../../audio/use-world-audio";
import overlay from "./world-overlay.module.css";

/** Top right, above the current note. */
export function RegionLabel({ region, copy }: { region: RegionDef; copy: PianoWorldCopy }) {
  return (
    <div className={overlay.region}>
      <Compass aria-hidden size={18} strokeWidth={1.5} />
      <span>{copy.regions[region.id]}</span>
    </div>
  );
}

/** Top-right: the note you're standing on (or, where a band plays, the chord you just played). */
export function NoteDisplay({ store }: { store: ValueStore<string | null> }) {
  const note = useStoreValue(store);
  return (
    <div className="pointer-events-none absolute right-0 top-10 p-4 md:p-6 group-data-[mobile]/sidebar-wrapper:left-[calc(.75rem+env(safe-area-inset-left))] group-data-[mobile]/sidebar-wrapper:right-auto group-data-[mobile]/sidebar-wrapper:top-[calc(.75rem+env(safe-area-inset-top))] group-data-[mobile]/sidebar-wrapper:p-0">
      <div
        aria-live="polite"
        className={cn(
          overlay.note,
          "px-1 text-right text-2xl font-medium hud-compact:text-xl tabular-nums",
          // leaves the way it came: a small settle, not a pop
          "origin-top-right transition-[opacity,scale] duration-200 motion-reduce:transition-none",
          note === null && "scale-95 opacity-0 motion-reduce:scale-100",
        )}
      >
        {note ?? "–"}
      </div>
    </div>
  );
}

type StatusCopy = Pick<PianoWorldCopy,
  "channel" | "online" | "connecting" | "full" | "offline" | "soundOn" | "soundOff" | "soundLoading"
>;

/** Who else is here: my channel and how many of us are in it (me included). */
function PresencePanel({ info, copy }: { info: PresenceInfo; copy: StatusCopy }) {
  if (info.status === "disabled") return null;
  if (info.status !== "online") {
    const label =
      info.status === "full" ? copy.full : info.status === "offline" ? copy.offline : copy.connecting;
    const Icon = info.status === "offline" ? WifiOff : Radio;
    return <div className={overlay.statusLine}>
      <Icon aria-hidden /><span>{label}</span>
    </div>;
  }
  return (
    <div className={overlay.statusLine}>
      <Radio aria-hidden />
      <span className={overlay.channel}>{copy.channel.replace("{channel}", String(info.channel ?? ""))}</span>
      <span>{copy.online.replace("{count}", (info.others.length + 1).toLocaleString())}</span>
    </div>
  );
}

/** Desktop presence and audio, clear of the world interaction prompt. */
export function StatusStack({
  info,
  audio,
  copy,
}: {
  info: PresenceInfo;
  audio: AudioState;
  copy: StatusCopy;
}) {
  const audioLabel = audio === "on" ? copy.soundOn : audio === "loading" ? copy.soundLoading : copy.soundOff;
  const AudioIcon = audio === "on" ? Volume2 : VolumeX;
  return (
    <div className={overlay.status} data-world-status="">
      <PresencePanel info={info} copy={copy} />
      <div className={overlay.statusLine}>
        <AudioIcon aria-hidden />
        <span className="hud-compact:sr-only">{audioLabel}</span>
      </div>
    </div>
  );
}
