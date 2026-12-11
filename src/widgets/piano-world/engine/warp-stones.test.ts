import { describe, expect, it } from "vitest";
import { WARP_STONES } from "./island";
import { ALWAYS_AWAKE, awakeStones, stillToSend, toSend, warpStonesIn } from "./warp-stones";
import { WORLD_CONTRACT } from "./world-contract";

describe("warp stones", () => {
  it("offer four destinations and preserve the account key of the northern stone", () => {
    const active = WARP_STONES.map(s => s.id);
    expect(active).toEqual(["plaza", "drums", "tower", "falls"]);
    // Older clients can still sync their retired pipe-forest key with the API.
    expect(WORLD_CONTRACT.warpStones.stones).toEqual(expect.arrayContaining(active));
    expect(ALWAYS_AWAKE).toEqual(["plaza"]);
  });

  it("are awake if the browser or the account has them, and the plaza always", () => {
    expect([...awakeStones([])]).toEqual(["plaza"]);
    expect(awakeStones(["drums"], ["tower", "plaza"])).toEqual(new Set(["plaza", "drums", "tower"]));
  });

  it("ignore anything stored or sent back that isn't a stone", () => {
    expect(warpStonesIn(["falls", "moon", 3, null])).toEqual(["falls"]);
    expect(warpStonesIn("drums")).toEqual([]);
    expect(awakeStones([], ["moon"])).toEqual(new Set(["plaza"]));
  });

  it("leave in the browser only what the account hasn't got yet", () => {
    // the drums were sent; the tower was woken while that request was out
    expect(stillToSend(["drums", "tower"], ["drums"])).toEqual(["tower"]);
    expect(stillToSend(["drums"], ["drums"])).toEqual([]);
  });

  it("send a guest's stones on signing in, but not the plaza", () => {
    expect(toSend(warpStonesIn(["plaza", "pipes", "tower", "falls"]))).toEqual(["tower", "falls"]);
    expect(awakeStones([], ["pipes", "tower"])).toEqual(new Set(["plaza", "tower"]));
    expect(toSend(["plaza"])).toEqual([]);
  });
});
