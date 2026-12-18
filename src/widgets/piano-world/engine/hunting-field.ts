export type HuntingField = "meadow" | "pasture";

export function isHuntingField(id: unknown): id is HuntingField {
  return id === "meadow" || id === "pasture";
}
