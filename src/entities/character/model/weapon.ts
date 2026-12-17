/** Playback rates for basic cuts. The equipment panel shows the tier only. */
export const attackRates = { fast: 1.35, normal: 1, slow: 0.7 } as const;
export type AttackSpeed = keyof typeof attackRates;

export const starterSword = { id: "cadence", speed: "normal" } as const;
