"use client";

import type { WorldDisplay } from "./world-types";
import type { FishingLedger } from "../lib/neon-fishing";

import { lazy, Suspense, type RefObject } from "react";
import type * as THREE from "three";
import type { RewardId } from "@/entities/character";
import type { RegionDef } from "../engine/regions";
import type { WarpStoneId } from "../engine/island";
import type { RemotePlayer } from "../net/protocol";
import { REWARD_OF } from "./hooks/use-course-run";
import { PianoFloor } from "./piano-floor";

const IslandScene = lazy(() => import("./island-scene").then(({ IslandScene }) => ({ default: IslandScene })));
const WaypointDecor = lazy(() => import("./waypoint-decor").then(({ WaypointDecor }) => ({ default: WaypointDecor })));
const CaveScene = lazy(() => import("./cave").then(({ CaveScene }) => ({ default: CaveScene })));
const CourseScene = lazy(() => import("./course-scene").then(({ CourseScene }) => ({ default: CourseScene })));
const DreamSea = lazy(() => import("./dream-sea").then(({ DreamSea }) => ({ default: DreamSea })));
const MusicBoxScene = lazy(() => import("./music-box").then(({ MusicBoxScene }) => ({ default: MusicBoxScene })));
const NeonSalon = lazy(() => import("./neon-salon").then(({ NeonSalon }) => ({ default: NeonSalon })));
const Pasture = lazy(() => import("./meadow/pasture").then(({ Pasture }) => ({ default: Pasture })));
const Meadow = lazy(() => import("./meadow/meadow").then(({ Meadow }) => ({ default: Meadow })));
const Yeoul = lazy(() => import("./yeoul/village"));
const Citadel = lazy(() => import("./citadel/citadel"));
const NeonCity = lazy(() => import("./neon-city").then(({ NeonCity }) => ({ default: NeonCity })));

export interface RegionSceneProps {
  region: RegionDef;
  /** Kordi's live position (renderers that follow or react to it) */
  player: THREE.Vector3;
  /** keys held down by everyone in the channel */
  pressed: RefObject<Set<number>>;
  rewards: readonly RewardId[];
  /** the cave's light, 0–1 (eased by the cave's frame) */
  caveLight: RefObject<number>;
  hasNecklace: boolean;
  cosmicCrown: boolean;
  remotes: RefObject<Map<string, RemotePlayer>>;
  awake: ReadonlySet<WarpStoneId>;
  warpAwakening?: WorldDisplay["warpAwakening"];
  skyFound: boolean;
  dreamFound: boolean;
  fishCollection?: Pick<FishingLedger, "donated" | "models">;
  inspect?: boolean;
}

/**
 * What a region is drawn on: a course's climb, the dream's sea of stars, the
 * cave's rock, the music box's velvet, or the keyboard floor; and on the island, the island itself
 * around the keys. The one place that picks a renderer by region.
 */
export function RegionScene(props: RegionSceneProps) {
  const { region, player } = props;
  const hasLandmarks = region.course || region.feature === "dream" || region.feature === "cave" || region.feature === "musicbox";
  return (
    <>
      <RegionGround {...props} />
      {region.id === "neon" ? <><NeonCity player={player} /><Suspense fallback={null}><NeonSalon /></Suspense></> : null}
      {hasLandmarks && <Suspense fallback={null}><WaypointDecor region={region} /></Suspense>}
      {region.island ? (
        <IslandScene player={player} awake={props.awake} warpAwakening={props.warpAwakening}
          skyFound={props.skyFound} dreamFound={props.dreamFound} crowned={props.cosmicCrown}
          fishCollection={props.fishCollection} inspect={props.inspect} />
      ) : null}
    </>
  );
}

function RegionGround({ region, player, pressed, rewards, caveLight, hasNecklace, remotes }: RegionSceneProps) {
  if (region.course) {
    const course = region.course;
    return <CourseScene key={course.id} course={course} player={player} pressed={pressed} rewardOwned={rewards.includes(REWARD_OF[course.id])} />;
  }
  switch (region.feature) {
    case "pasture":
      return <Pasture player={player} />;
    case "meadow":
      return <Meadow player={player} />;
    case "yeoul":
      return <Yeoul player={player} />;
    case "citadel":
      return <Citadel player={player} />;
    case "dream":
      return <DreamSea player={player} />;
    case "cave":
      return <CaveScene player={player} light={caveLight} owned={hasNecklace} remotes={remotes} />;
    case "salon":
      return <NeonSalon interior />;
    case "musicbox":
      return <MusicBoxScene />;
    default:
      return <PianoFloor pressed={pressed} theme={region.theme} ground={!region.island && region.id !== "neon"} keys={region.keys}
        floorStyle={region.id === "lounge" ? "wood" : region.id === "cathedral" ? "stone" : undefined}
      />;
  }
}
