import type { BufferGeometry } from "three";
import type { SouthFish } from "../../../lib/neon-fishing";
import { FishSculpt } from "./sculpt";
import { blueTang, butterflyfish, clownfish, lionfish, seahorse } from "./south-reef";
import { flyingfish, needlefish, parrotfish, pufferfish, stingray } from "./south-pelagic";

const sculptors = { clownfish, butterflyfish, seahorse, lionfish, stingray, pufferfish, flyingfish, needlefish, parrotfish, blueTang } satisfies Record<SouthFish, (sculpt: FishSculpt) => void>;

export function buildSouthFish(id: SouthFish): BufferGeometry {
  const sculpt = new FishSculpt();
  sculptors[id](sculpt);
  const geometry = sculpt.finish();
  // A slight bank exposes the ray's dorsal disc and the flying fish's extended paired wings.
  if (id === "stingray") geometry.rotateX(.53);
  if (id === "flyingfish") geometry.rotateX(.34);
  return geometry;
}
