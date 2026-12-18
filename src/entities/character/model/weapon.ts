import type { ApiSchema } from "@/shared/api";

/** Playback rates for basic cuts. The equipment panel shows the tier only. */
export const attackRates = { fast: 1.35, normal: 1, slow: 0.7 } as const;
export type AttackSpeed = keyof typeof attackRates;
export type OwnedWeapon = ApiSchema<"OwnedWeapon">;

// Only guests and isolated previews start from local data. Members use their account snapshot.
export const starterSword = {
  id: "cadence",
  weaponType: "oneHandedSword",
  speed: "normal",
  lightAction: "cadence_combo",
  heavyAction: "chord_slash",
  lightFp: 0,
  heavyFp: 12,
  equipped: true,
} as const satisfies OwnedWeapon;

export type PlayableWeapon = OwnedWeapon & {
  id: "cadence";
  weaponType: "oneHandedSword";
  speed: AttackSpeed;
};

export function canRenderWeapon(weapon: OwnedWeapon): weapon is PlayableWeapon {
  return weapon.id === "cadence" && weapon.weaponType === "oneHandedSword"
    && weapon.lightAction === "cadence_combo" && weapon.heavyAction === "chord_slash"
    && Object.hasOwn(attackRates, weapon.speed)
    && Number.isSafeInteger(weapon.lightFp) && weapon.lightFp >= 0
    && Number.isSafeInteger(weapon.heavyFp) && weapon.heavyFp >= 0;
}

export function equippedWeapon(weapons?: readonly OwnedWeapon[]) {
  const equipped = weapons?.find(weapon => weapon.equipped);
  return equipped && canRenderWeapon(equipped) ? equipped : undefined;
}

export function weaponCosts(weapon: PlayableWeapon) {
  return { cut: weapon.lightFp, chord: weapon.heavyFp };
}
