import { expect, it } from "vitest";
import { spatialBatches } from "./spatial-batches";

it("groups instances on both sides of zero and keeps their original seed indices", () => {
  const items = [{ x: -1, z: -1 }, { x: 0, z: 0 }, { x: 30, z: -1 }, { x: -29, z: -30 }];
  const cells = spatialBatches(items, 30);
  expect(cells.map(({ key, indices }) => [key, indices])).toEqual([
    ["-1:-1", [0, 3]], ["0:0", [1]], ["1:-1", [2]],
  ]);
  for (const cell of cells) expect(cell.items).toEqual(cell.indices.map((i) => items[i]));
});
