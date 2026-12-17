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

/** Move 10% of the opening cut's base power into the finisher. */
export function cutPower(attack: number, stage: number) {
  return attack + (stage - 1) * Math.round(attack * 0.1);
}

/** Whole-number rolls, with at least one point of spread even for pet attacks. */
export function damageRange(power: number) {
  const spread = Math.max(1, Math.round(power * 0.1));
  return { min: Math.max(1, power - spread), max: power + spread };
}

export function comboRange(attack: number) {
  return { min: damageRange(cutPower(attack, 0)).min, max: damageRange(cutPower(attack, 2)).max };
}

export function rollDamage(power: number, defense: number, random: () => number) {
  const { min, max } = damageRange(power);
  const attack = min + Math.floor(random() * (max - min + 1));
  return Math.max(1, attack - defense);
}

export function calculateStats(points: Allocation) {
  return {
    hp: 100 + points.vigor * 10,
    fp: 40 + points.mind * 5,
    attack: 10 + points.strength,
    // Start at 5%. Each early dexterity point adds nearly one percentage point.
    critChance: 0.05 + (0.5 * points.dexterity) / (50 + points.dexterity),
    skillDamage: 20 + points.intelligence * 2,
  };
}
