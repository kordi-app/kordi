import { createContext } from "react";
import type { VILLAGERS } from "../../engine/interactables";

export type Keeper = keyof typeof VILLAGERS;
export const Conversation = createContext<Keeper | null>(null);
