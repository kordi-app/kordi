"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { FishingRod, WhaleSculpt } from "@/entities/character/three";
import type { CatPreviewMotion } from "../piano-cat-asset";
import { COURSES } from "../../engine/course";
import { HALL_FRONT_PIER, HALL_PIER } from "../../engine/hall-pier";
import { LAMPS, WARP_STONES } from "../../engine/island";
import { INTERACTABLES, interactablesIn } from "../../engine/interactables";
import { ballSpawns } from "../../engine/ball";
import { SPAWN } from "../../engine/layout";
import { isDrawn, REGIONS, type RegionId } from "../../engine/regions";
import type { RemotePlayer } from "../../net/protocol";
import { RegionScene } from "../region-scene";
import { RegionDecor } from "../region-decor";
import { Portal } from "../portal";
import { PianoFloor } from "../piano-floor";
import { NoteBall } from "../note-ball";
import { TargetBeam } from "../target-beam";
import { ChordCardStand, DiscoBall, Jukebox, MusicBox, PianoCat, Teacher } from "../world-props";
import { NeonAlley } from "../neon-alley";
import { NeonCity } from "../neon-city";
import { NeonWorldDressing } from "../neon-world-dressing";
import { NeonVenuePropPreview } from "../music-venue-decor";
import { NeonRelay } from "../neon-relay";
import { NeonStreetProps } from "../neon-street-props";
import { HallFishingPier, NeonFishingMarket } from "../neon-fishing/market";
import { NeonStage } from "../room-dressing";
import { WaypointPreview } from "../waypoint-decor";
import { Dragon } from "../storm-temple";
import { DreamIsles } from "../dream-isles";
import { BellTower } from "../island/bell-tower";
import { CatSpot } from "../island/cat-spot";
import { DreamingStatue } from "../island/dreaming-statue";
import { DrumValley } from "../island/drum-valley";
import { FallsSpray } from "../island/falls-spray";
import { HarpFalls } from "../island/harp-falls";
import { IllusoryWall } from "../island/illusory-wall";
import { IslandDressing } from "../island/island-dressing";
import { IslandLife } from "../island/island-life";
import { NatureScene } from "../island/nature-scene";
import { NightLights } from "../island/night-lights";
import { PipeForest } from "../island/pipe-forest";
import { SkyIsland } from "../island/sky-island";
import { TailorStall } from "../island/tailor-stall";
import { WarpStoneMesh } from "../island/warp-stones";
import { XyloBridge } from "../island/xylo-bridge";
import { LoungeModelPreview } from "./lounge-model-preview";
import { PORTALS, PROPS, type PropId } from "./world-library";

export type WorldAsset = { kind: "region"; id: RegionId } | { kind: "prop"; id: PropId } | { kind: "portal"; id: string };
const AWAKE = new Set(WARP_STONES.map((stone) => stone.id));
const ORGANIZATION = { studioContainer: true };
const noop = () => {};

function Interactable({ id, active }: { id: string; active: boolean }) {
  // Retain the standalone sculptures in the studio without placing them in the hall.
  const item = id === "teacher" || id === "chordCard"
    ? { id, region: "hall", x: 0, z: 0, radius: 0, solid: 0 } as const
    : INTERACTABLES.find(entry => entry.id === id);
  if (!item) return null;
  switch (item.id) {
    case "cat": return <PianoCat petting={active} walkedAt={null} onKey={noop} onPosition={noop} />;
    case "chordCard": return <ChordCardStand item={item} />;
    case "teacher": return <Teacher item={item} />;
    case "musicBox": return <MusicBox item={item} playing={active} />;
    case "jukebox": return <Jukebox item={item} playing={active} />;
    case "discoBall": return <DiscoBall item={item} party={active} />;
    default: return null; // Shops, piers and delivery stations are already mounted by the region.
  }
}

function RegionPreview({ id, active }: { id: RegionId; active: boolean }) {
  const region = REGIONS[id];
  const spawn = region.entry ?? SPAWN;
  const player = useMemo(() => new Vector3(spawn.x, 0, spawn.z), [spawn]);
  const pressed = useMemo(() => ({ current: new Set(active ? [60, 64, 67] : []) }), [active]);
  const caveLight = useMemo(() => ({ current: active ? 1 : 0.48 }), [active]);
  const others = useRef(new Map<string, RemotePlayer>());
  return <>
    <group name="Region geometry" userData={ORGANIZATION} key={id}>
      <RegionScene region={region} player={player} pressed={pressed} rewards={[]} caveLight={caveLight} remotes={others}
        hasNecklace={false} cosmicCrown skyFound dreamFound awake={AWAKE} inspect />
    </group>
    <group name="Region dressing" userData={ORGANIZATION}><RegionDecor region={id} party={active} pressed={pressed} /></group>
    {id === "neon" && <NeonWorldDressing alleyPreview={active} />}
    <group name="NPCs and interactable models" userData={ORGANIZATION}>
      {interactablesIn(id).map((item) => <group key={item.id} name={item.id}><Interactable id={item.id} active={active} /></group>)}
    </group>
    <group name="Portals" userData={ORGANIZATION}>
      {region.portals.filter(isDrawn).map((portal) => <group key={`${portal.to}-${portal.x}-${portal.y ?? 0}`} name={`Portal → ${portal.to}`}>
        <Portal portal={portal} glow={region.theme.dark || active} />
      </group>)}
    </group>
    {ballSpawns(id, spawn).map((point, index) => <group key={index} name={`Note ball ${index + 1}`} position={[point.x, 0.42, point.z]}>
      <NoteBall accent={region.theme.accent} />
    </group>)}
  </>;
}

function SwimmingWhale({ active }: { active: boolean }) {
  const stroke = useRef(0);
  useFrame((_, dt) => { if (active) stroke.current += Math.min(dt, 0.05) * 3; });
  return <WhaleSculpt stroke={stroke} />;
}

function RodPreview({ active }: { active: boolean }) {
  const state = useRef({ castAt: 0, biteAt: 0, endAt: 0, reelAt: 0, caught: false, distance: 2.5, waterY: 0, reduced: false });
  useEffect(() => {
    const now = Date.now();
    Object.assign(state.current, { castAt: active ? now : 0, biteAt: now + 1300, endAt: now + 5000 });
  }, [active]);
  return <FishingRod state={state} />;
}

function PropPreview({ id, active, catMotion }: { id: PropId; active: boolean; catMotion?: CatPreviewMotion }) {
  const player = useMemo(() => new Vector3(-62, 0, -46), []);
  const pressed = useMemo(() => ({ current: new Set(active ? [60, 64, 67] : []) }), [active]);
  switch (id) {
    case "keyboard": return <PianoFloor theme={REGIONS.hall.theme} pressed={pressed} ground={false} />;
    case "cat": return <PianoCat petting={false} walkedAt={null} onKey={noop} onPosition={noop} inspect previewMotion={catMotion} />;
    case "chordCard": case "teacher": case "musicBox": case "jukebox": case "discoBall": return <Interactable id={id} active={active} />;
    case "rod": return <RodPreview active={active} />;
    case "noteBall": return <group position-y={0.42}><NoteBall accent={REGIONS.hall.theme.accent} /></group>;
    case "target": return <TargetBeam midi={60} color={REGIONS.hall.theme.accent} />;
    case "tower": return <BellTower player={player} />;
    case "bridge": return <XyloBridge />;
    case "falls": return <HarpFalls />;
    case "cliffMist": return <FallsSpray position={[0, 0, 0]} halfWidth={3} />;
    case "drums": return <DrumValley />;
    case "pipes": return <PipeForest />;
    case "lamps": return <group name={`${LAMPS.length} grouped lamp instances`}><NightLights /></group>;
    case "greenery": return <NatureScene inspect />;
    case "hallDressing": return <IslandDressing />;
    case "hallLife": return <IslandLife />;
    case "tailor": return <TailorStall />;
    case "frontPier": return <HallFishingPier pier={HALL_FRONT_PIER} />;
    case "northPier": return <HallFishingPier pier={HALL_PIER} />;
    case "warp": return <>{WARP_STONES.map((stone) => <group key={stone.id} name={stone.id}><WarpStoneMesh stone={stone} awake={active} /></group>)}</>;
    case "statue": return <DreamingStatue />;
    case "skyIsland": return <SkyIsland found={active} />;
    case "catPaws": return <CatSpot found />;
    case "caveWall": return <IllusoryWall player={player} crowned={active} />;
    case "city": return <NeonCity player={player} />;
    case "street": return <NeonStreetProps />;
    case "market": return <NeonFishingMarket />;
    case "relay": return <NeonRelay />;
    case "neonStage": return <NeonStage />;
    case "neonAlley": return <NeonAlley previewOpen={active} />;
    case "neonSequencer": return <NeonVenuePropPreview piece="sequencer" />;
    case "neonMural": return <NeonVenuePropPreview piece="mural" />;
    case "cathedral": return <RegionDecor region="cathedral" pressed={pressed} />;
    case "lounge": return <LoungeModelPreview />;
    case "dragon": return <Dragon course={COURSES.ruins} inspect />;
    case "dreamIsles": return <DreamIsles />;
    case "adultWhale": return <SwimmingWhale active={active} />;
    case "Hall_Milepost": case "Cloud_Chimes": case "Night_Orrery": case "Ruins_Wingstone":
    case "Dream_Coral": case "Cave_Geode": case "Comb_Relief":
      return <WaypointPreview part={id} />;
  }
}

export function WorldAssetView({ asset, active, catMotion }: { asset: WorldAsset; active: boolean; catMotion?: CatPreviewMotion }) {
  if (asset.kind === "region") return <group name={asset.id} userData={ORGANIZATION}><RegionPreview id={asset.id} active={active} /></group>;
  if (asset.kind === "prop") return <group name={PROPS[asset.id][1]}><PropPreview id={asset.id} active={active} catMotion={catMotion} /></group>;
  const entry = PORTALS.find((portal) => portal.id === asset.id);
  return entry ? <group name={`${entry.from} → ${entry.portal.to}`}><Portal portal={entry.portal} glow={active || REGIONS[entry.from].theme.dark} /></group> : null;
}
