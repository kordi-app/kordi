import { Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { catchPose, placeCatch, rodPose, type FishingMotion } from "../model/fishing-motion";
import { poseFishingArm } from "./fishing-rod";

it("scoops with one mitten, supports a heavy catch with both, then restores the rod grip", () => {
  const state: FishingMotion = {
    castAt: 5000, biteAt: 9000, endAt: 11000, reelAt: 10000, caught: true,
    distance: 3, waterY: -.04, reduced: false,
    catchGrip: { effort: 1, mouth: [1.45, 0, 0], clearance: [1.5, .6, .9], palmSpan: .37,
      // The broad ends clear the shoulders. Only the central section is carried.
      sections: [[-1.25,0,.25,.4,.9],[0,0,.65,.35,.255],[1.25,0,.25,.4,.9]],
      belly: .31, support: [[-.37, -.24, -.22], [.37, -.15, -.16]] },
  };
  const transfer = catchPose(state, state.reelAt + 920)!;
  expect(transfer.leftWeight).toBeGreaterThan(0);
  expect(transfer).toMatchObject({ armWeight: 0, rodScale: 1 });
  const arm = new Mesh();
  for (const elapsed of [1350, 1850]) {
    const now = state.reelAt + elapsed;
    const pose = catchPose(state, now)!;
    const placed = placeCatch(pose, { x: .22, y: 1.4, z: .44 }, -.03);
    for (const side of [-1, 1] as const) {
      const palm = side === -1 ? placed.left : placed.right;
      poseFishingArm(arm, side, rodPose(state, now), 0, side === -1 ? pose.leftWeight : pose.armWeight, palm);
      expect(arm.scale.y).toBe(1);
      arm.updateMatrix();
      const tip = new Vector3(0, -.295, 0).applyMatrix4(arm.matrix);
      expect(tip.distanceTo(new Vector3(palm.x, palm.y, palm.z))).toBeLessThan(.08);
      expect(tip.y).toBeGreaterThan(.25);
    }
  }
  for (const weight of [.25, .75, 1]) {
    poseFishingArm(arm, 1, rodPose(state, 11500), 0, weight, { x: .4, y: .2, z: 2 });
    expect(arm.scale.toArray()).toEqual([1, 1, 1]);
  }
  poseFishingArm(arm, 1, rodPose(state, 14000), 0, 0);
  expect(arm.scale.y).toBe(1);
});
