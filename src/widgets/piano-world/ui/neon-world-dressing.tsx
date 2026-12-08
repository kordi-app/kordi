"use client";

import { NeonAlley } from "./neon-alley";
import { NeonFishingMarket } from "./neon-fishing/market";
import { NeonRelay } from "./neon-relay";
import { NeonStreetProps } from "./neon-street-props";

/** One list of Neon scenery for the game and for the map inspector. */
export function NeonWorldDressing({ alleyPreview }: { alleyPreview?: boolean }) {
  return <>
    <group name="Relay stops"><NeonRelay /></group>
    <group name="Neon street props"><NeonStreetProps /></group>
    <NeonAlley previewOpen={alleyPreview} />
    <group name="Fish market"><NeonFishingMarket /></group>
  </>;
}
