import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE } from "@/entities/character";
import { changedOutfitSlots, guestHat, guestOutfit } from "./guest-outfit";

describe("guest equipment", () => {
  it("keeps automatic rewards until their slot is changed, including the cave crown", () => {
    const choices = changedOutfitSlots(DEFAULT_APPEARANCE, { ...DEFAULT_APPEARANCE, body: "mint" });
    expect(choices).toEqual({ body: "mint" });
    const crowns = ["star-crown", "flame-crown"] as const;
    expect(guestHat(choices, crowns, false)).toBe("flame-crown");
    expect(guestHat(choices, crowns, true)).toBe("star-crown");
    expect(guestHat({ ...choices, hat: null }, crowns, true)).toBeNull();
    expect(guestOutfit(choices, null, ["gold-necklace", "moon-whale"])).toMatchObject({
      body: "mint", accessory: "gold-necklace", pet: "moon-whale",
    });
    expect(guestOutfit({ accessory: null, pet: null }, null, ["gold-necklace", "moon-whale"])).toMatchObject({
      accessory: null, pet: null,
    });
  });

  it("cannot turn a saved equipment choice into an earned reward", () => {
    const saved = { hat: "star-crown", accessory: "gold-necklace", pet: "moon-whale" } as const;
    expect(guestOutfit(saved, guestHat(saved, [], true), [])).toEqual(DEFAULT_APPEARANCE);
  });
});
