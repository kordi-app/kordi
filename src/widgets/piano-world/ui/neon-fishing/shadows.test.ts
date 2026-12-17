import { Vector3 } from "three";
import { expect, it } from "vitest";
import { oceanShadowPose, schoolRevision } from "../../fishing-water";
import { applyFishing, emptyFishingLedger } from "../../lib/neon-fishing";
import { selectWorldHarbor } from "../../lib/world-harbor-view";
import { steer } from "./school-motion";
import { updateSchool } from "./shadows";

const pier = new Vector3(-4, 0, 55);
const empty = () => ({ x: Infinity, z: Infinity, school: -1, shadows: [] });

it.each([
  [1797520500000, "2:13", "emperorAngel"],
  [1797538500000, "2:15", "sergeantMajor"],
  [1797891300000, "0:13", "flyingfish"],
  [1797952500000, "-2:13", undefined],
] as const)("keeps the swimming followers when a flying fish is caught at %i in %s", (at, key, next) => {
  const before = updateSchool(empty(), pier, "front", schoolRevision(at), at - 1000);
  const school = before.shadows.find(f => f.key === key)!;
  expect(school.species).toBe("flyingfish");
  const pose = oceanShadowPose(school, at, school.water, { x: 0, z: 0, facing: 0 });
  const followers = school.followers!;
  for (const member of followers) steer(member, followers, pose, pose.facing, 1/60, 0, 0, false, school.water);
  const cast = { site: "front", fish: school.species, shadow: key, id: "line", target: pose, bite: at - 300, end: at + 800 } as const;
  const { ledger } = applyFishing({ ...emptyFishingLedger(), cast }, { type: "reel", site: "front", id: cast.id, at });
  expect(ledger.basket.flyingfish).toBe(1);
  expect(ledger.shy[key]).toBe(at + 48_000);

  const after = updateSchool(before, pier, "front", schoolRevision(at), at, ledger);
  const remaining = after.shadows.filter(f => f.key === key);
  expect(remaining).toHaveLength(1);
  expect(remaining[0].followers).toBe(followers);
  expect(remaining[0].species).toBe("flyingfish");
  expect(remaining[0].resting).toEqual({ since: at, until: at + 48_000 });
  const refreshed = { ...ledger, shy: { ...ledger.shy } };
  const later = updateSchool(after, pier, "front", schoolRevision(at + 10_000), at + 10_000, refreshed);
  const swimming = later.shadows.find(f => f.key === key);
  expect(swimming?.followers).toBe(followers);
  expect(swimming?.resting?.since).toBe(at);
  const renewed = updateSchool(later, pier, "front", schoolRevision(at + 48_000), at + 48_000, refreshed);
  const replacement = renewed.shadows.find(f => f.key === key);
  expect(replacement?.species).toBe(next);
  expect(replacement?.resting).toBeUndefined();
  expect(replacement?.followers).not.toBe(followers);
});

it("keeps creek minnows through a missed bite and a second cast without revealing the next resident", () => {
  const at = 1797991986925;
  const creek = new Vector3(49, 0, 5);
  const key = "12:1";
  const before = updateSchool(empty(), creek, "stream", schoolRevision(at), at - 1000);
  const fish = before.shadows.find(f => f.key === key)!;
  expect(fish.species).toBe("minnow");
  const followers = fish.followers!;
  for (const member of followers) steer(member, followers, fish, fish.facing, 1/60, 0, 0, true, fish.water);
  const cast = { site: "stream", shadow: key, fish: fish.species, id: "creek", target: fish, bite: at - 800, end: at } as const;
  const ledger = { ...emptyFishingLedger(), cast };
  const preview = selectWorldHarbor(ledger)!.collection.expired!;
  const expired = updateSchool(before, creek, "stream", schoolRevision(at), at + 1, preview);
  expect(expired.shadows.find(f => f.key === key)?.followers).toBe(followers);
  const next = applyFishing(ledger, { type: "cast", site: "stream", id: "again", at: at + 1000, waitRoll: 0, fishRoll: 0 }).ledger;
  expect(next.cast?.id).toBe("again");
  expect(next.basket.minnow).toBe(0);
  const recast = updateSchool(expired, creek, "stream", schoolRevision(at), at + 1000, next);
  expect(recast.shadows.find(f => f.key === key)?.followers).toBe(followers);
  const reloaded = updateSchool(empty(), creek, "stream", schoolRevision(at), at + 1000, next);
  expect(reloaded.shadows.some(f => f.key === key)).toBe(false);
  // The accepted recast settles the old line one second after the expiry preview.
  const until = next.shy[key];
  expect(until).toBe(at + 1000 + 36_000);
  const renewed = updateSchool(recast, creek, "stream", schoolRevision(until), until, next);
  expect(renewed.shadows.find(f => f.key === key)?.species).toBe("grassCarp");
});
