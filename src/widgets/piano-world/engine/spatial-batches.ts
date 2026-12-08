/** Spatial batches keep instance draws local without changing seeded colours or poses. */
export function spatialBatches<T extends { x: number; z: number }>(items: readonly T[], size: number) {
  const cells = new Map<string, { key: string; items: T[]; indices: number[] }>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const key = `${Math.floor(item.x / size)}:${Math.floor(item.z / size)}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { key, items: [], indices: [] };
      cells.set(key, cell);
    }
    cell.items.push(item);
    cell.indices.push(i);
  }
  return [...cells.values()];
}
