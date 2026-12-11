"use client";

import type { ComponentProps } from "react";
import { CharacterInventory } from "@/features/character-customize";
import { fishingTransaction } from "../lib/neon-fishing-store";
import { useHarborLedger } from "./hooks/use-harbor-ledger";
import { FishStacks } from "./hud/fish-basket";

export function HarborInventory({ owner, guest, view }: { owner: string; view?: NonNullable<ComponentProps<typeof CharacterInventory>>["view"]; guest?: NonNullable<ComponentProps<typeof CharacterInventory>>["guest"] }) {
  const wardrobe = useHarborLedger(owner)?.ledger?.wardrobe;
  return <CharacterInventory view={view} guest={guest} wardrobe={wardrobe && {
    ...wardrobe,
    wear: (item) => fishingTransaction(owner, { type: "wearFashion", item }),
    remove: (slot) => fishingTransaction(owner, { type: "removeFashion", slot }),
  }}>{view === "items" ? <FishStacks owner={owner} /> : null}</CharacterInventory>;
}
