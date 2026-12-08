"use client";

import type { WorldDisplay } from "./world-types";

import { memo } from "react";
import type * as THREE from "three";
import { CAVE, CLIFF, STREAM, WARP_STONES, type WarpStoneId } from "../engine/island";
import { STATUE } from "../engine/statue";
import { BellTower } from "./island/bell-tower";
import { DrumValley } from "./island/drum-valley";
import { Ground } from "./island/ground";
import { HarpFalls } from "./island/harp-falls";
import { IslandDressing } from "./island/island-dressing";
import { IslandLife } from "./island/island-life";
import { NatureScene } from "./island/nature-scene";
import { PlayerMarker } from "./island/player-marker";
import { HallFishingPier } from "./neon-fishing/market";
import { HALL_TAILOR } from "../engine/hall-tailor";
import { TailorStall } from "./island/tailor-stall";
import { HALL_PIERS } from "../engine/hall-pier";
import { NightLights } from "./island/night-lights";
import { PipeForest } from "./island/pipe-forest";
import { SkyIsland } from "./island/sky-island";
import { CatSpot } from "./island/cat-spot";
import { DreamingStatue } from "./island/dreaming-statue";
import { Zone } from "./island/shared";
import { WarpStoneMesh } from "./island/warp-stones";
import { WaterReflection } from "./island/water-reflection";
import { quality } from "./quality";
import { XyloBridge } from "./island/xylo-bridge";

/**
 * Everything around the keyboard plaza. Static except for small reactions
 * the simulation triggers through islandHits, and the lamps and stars that
 * follow the day.
 */
export const IslandScene = memo(function IslandScene({
  player,
  awake,
  warpAwakening,
  skyFound,
  dreamFound,
  inspect = false,
}: {
  /** Kordi's live position (mutated in place), for drawing only what's near */
  player: THREE.Vector3;
  awake: ReadonlySet<WarpStoneId>;
  warpAwakening?: WorldDisplay["warpAwakening"];
  skyFound: boolean;
  dreamFound: boolean;
  /** The model inspector shows distant assets without running the player simulation. */
  inspect?: boolean;
}) {
  return (
    <group>
      {/* the water's soft mirror draws the scene a second time: only where there is power to spare */}
      {!inspect && quality.tier === "high" ? <WaterReflection /> : null}
      <Ground />
      <NatureScene inspect={inspect} />
      <PlayerMarker player={player} />
      <IslandDressing />
      <IslandLife />
      <NightLights />
      <Zone x={HALL_TAILOR.x} z={HALL_TAILOR.z} player={player} uncull={inspect}><TailorStall /></Zone>
      {HALL_PIERS.map(pier => (
        <Zone key={pier.z} x={pier.x} z={pier.z} player={player} uncull={inspect}><HallFishingPier pier={pier} /></Zone>
      ))}
      <Zone x={STREAM.x + 2} z={0} player={player} uncull={inspect}>
        <XyloBridge />
      </Zone>
      <Zone x={72} z={0} player={player} uncull={inspect}>
        <DrumValley />
      </Zone>
      {/* the tower is the landmark: always drawn, so it's there on the horizon */}
      <BellTower player={player} />
      <SkyIsland found={skyFound} />
      <CatSpot found={dreamFound} />
      <Zone x={-60} z={0} player={player} uncull={inspect}>
        <PipeForest />
      </Zone>
      <Zone x={(CAVE.x0 + CAVE.x1) / 2} z={CLIFF.front} player={player} uncull={inspect}>
        <HarpFalls />
      </Zone>
      <Zone x={STATUE.x} z={STATUE.z} player={player} uncull={inspect}>
        <DreamingStatue />
      </Zone>
      {WARP_STONES.map((stone) => (
        <WarpStoneMesh
          key={stone.id}
          stone={stone}
          awake={awake.has(stone.id)}
          awakeningAt={warpAwakening?.id === stone.id ? warpAwakening.startedAt : undefined}
        />
      ))}
    </group>
  );
});
