import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE, equippedHeadwear } from "@/entities/character";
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

  it("lights the earned crown only while it is the visible headpiece", () => {
    const baseHat = guestHat(null, ["star-crown"], true);
    expect(equippedHeadwear(baseHat)).toBe("star-crown");
    expect(equippedHeadwear(baseHat, { headwear: "buoy-cap" })).toBe("buoy-cap");
    expect(equippedHeadwear(baseHat, { headwear: null, garment: "tide-sailor" })).toBe("star-crown");
    expect(equippedHeadwear(null, { headwear: null })).toBeNull();
  });

  it("cannot turn a saved equipment choice into an earned reward", () => {
    const saved = { hat: "star-crown", accessory: "gold-necklace", pet: "moon-whale" } as const;
    expect(guestOutfit(saved, guestHat(saved, [], true), [])).toEqual(DEFAULT_APPEARANCE);
    expect(guestOutfit({ accessory: "musicbox-brooch" }, null, ["gold-necklace"]).accessory).toBe("gold-necklace");
    expect(guestOutfit(saved, null, ["musicbox-brooch"]).accessory).toBe("musicbox-brooch");
    expect(guestOutfit({ accessory: null }, null, ["musicbox-brooch"]).accessory).toBeNull();
  });
});
