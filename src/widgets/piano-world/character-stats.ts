export const attributes = ["vigor", "mind", "strength", "dexterity", "intelligence"] as const;
export type Attribute = (typeof attributes)[number];
export type Allocation = Readonly<Record<Attribute, number>>;
export interface CharacterGrowth {
  level: number;
  attributes: Allocation;
}

export const initialGrowth: CharacterGrowth = {
  level: 1,
  attributes: { vigor: 0, mind: 0, strength: 0, dexterity: 0, intelligence: 0 },
};

export function remaining(level: number, points: Allocation) {
  return attributes.reduce((left, key) => left - points[key], level - 1);
}

export function calculateStats(points: Allocation) {
  return {
    hp: 100 + points.vigor * 10,
    fp: 40 + points.mind * 5,
    attack: 10 + points.strength,
    // Diminishing returns keep the interval longer than the attack animation.
    skillCooldown: 1 + 20 / (10 + points.dexterity),
    skillDamage: 20 + points.intelligence * 2,
  };
}
