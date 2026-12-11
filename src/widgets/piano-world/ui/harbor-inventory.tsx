"use client";

import type { ComponentProps } from "react";
import { CharacterInventory } from "@/features/character-customize";
import { fishingTransaction } from "../lib/neon-fishing-store";
import { useHarborLedger } from "./hooks/use-harbor-ledger";

export function HarborInventory({ owner, guest }: { owner: string; guest?: NonNullable<ComponentProps<typeof CharacterInventory>>["guest"] }) {
  const wardrobe = useHarborLedger(owner)?.ledger?.wardrobe;
  return <CharacterInventory guest={guest} wardrobe={wardrobe && {
    ...wardrobe,
    wear: (item) => fishingTransaction(owner, { type: "wearFashion", item }),
    remove: (slot) => fishingTransaction(owner, { type: "removeFashion", slot }),
  }} />;
}
