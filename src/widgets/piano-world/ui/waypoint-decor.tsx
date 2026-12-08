"use client";

import { CAVE_ARRIVAL } from "../engine/cave";
import { goalSpots } from "../engine/course";
import { DREAM_ARRIVAL } from "../engine/dream-sea";
import { MUSICBOX_HOME } from "../engine/music-box";
import type { BufferGeometry } from "three";
import type { RegionDef } from "../engine/regions";
import { makeSceneMeshesHook } from "./scene-mesh-kit";

export const WAYPOINT_MESHES = ["Cloud_Chimes", "Night_Orrery", "Ruins_Wingstone", "Dream_Coral", "Cave_Geode", "Comb_Relief", "Hall_Milepost"] as const;
type WaypointPart = (typeof WAYPOINT_MESHES)[number];
const useWaypoints = makeSceneMeshesHook("world-waypoints.glb", WAYPOINT_MESHES);
const COURSE_MODELS = { clouds: "Cloud_Chimes", night: "Night_Orrery", ruins: "Ruins_Wingstone" } as const;

type Point = { x: number; y?: number; z: number };
type Accent = { key: WaypointPart; at: Point; scale?: number; glow?: string };
const previewGlow: Partial<Record<WaypointPart, string>> = { Dream_Coral: "#8f76c6", Cave_Geode: "#9c75d8" };

function WaypointMesh({ part, geometry, at, scale, glow }: {
  part: WaypointPart; geometry: BufferGeometry; at?: Point; scale?: number; glow?: string;
}) {
  return <mesh name={part} geometry={geometry} position={at ? [at.x, at.y ?? 0, at.z] : undefined}
    scale={scale} receiveShadow>
    <meshStandardMaterial vertexColors roughness={0.76} emissive={glow} emissiveIntensity={glow ? 0.16 : 0} />
  </mesh>;
}

export function WaypointPreview({ part }: { part: WaypointPart }) {
  const models = useWaypoints();
  return models ? <WaypointMesh part={part} geometry={models[part]} glow={previewGlow[part]} /> : null;
}

export function WaypointDecor({ region }: { region: RegionDef }) {
  const models = useWaypoints();
  if (!models) return null;
  const decorations: Accent[] = [];
  if (region.course) {
    const course = region.course;
    const key = COURSE_MODELS[course.id];
    const { portal } = goalSpots(course);
    const finish = course.platforms[course.goalIndex];
    const dx = Math.max(1.9, finish.width / 2 + 0.17);
    decorations.push({ key, at: { x: portal.x + dx, y: portal.y, z: portal.z - 0.4 }, scale: 0.86 });
    for (const platform of course.platforms.filter((p) => p.kind === "rest").slice(0, 2)) {
      decorations.push({ key, at: { x: platform.x - platform.width / 2 - 0.38, y: platform.y - 0.24, z: platform.z - 0.61 }, scale: 0.65 });
    }
  } else if (region.id === "hall") {
    for (const gate of region.portals.filter(({ to }) => to === "neon" || to === "cathedral" || to === "lounge")) {
      decorations.push({ key: "Hall_Milepost", at: { x: gate.x + 1.86, z: gate.z + 0.25 } });
    }
  } else if (region.id === "whale") {
    decorations.push({ key: "Dream_Coral", at: { x: DREAM_ARRIVAL.x + 3.1, z: DREAM_ARRIVAL.z - 2.25 }, scale: 1.3, glow: "#8f76c6" });
    decorations.push({ key: "Dream_Coral", at: { x: DREAM_ARRIVAL.x - 1.8, z: DREAM_ARRIVAL.z - 3.8 }, scale: 0.73, glow: "#a48dce" });
  } else if (region.id === "cave") {
    decorations.push({ key: "Cave_Geode", at: { x: CAVE_ARRIVAL.x + 1.01, z: CAVE_ARRIVAL.z - 0.6 }, scale: 0.38, glow: "#8c69bb" });
    decorations.push({ key: "Cave_Geode", at: { x: CAVE_ARRIVAL.x - 1.01, z: CAVE_ARRIVAL.z + 0.68 }, scale: 0.42, glow: "#9c75d8" });
  } else if (region.id === "musicbox") {
    decorations.push({ key: "Comb_Relief", at: { x: MUSICBOX_HOME.x + 2.28, z: MUSICBOX_HOME.z - 1.3 }, scale: 0.82 });
  }
  return <group name="Blender landmarks">{decorations.map(({ key, at, scale, glow }, i) => (
    <WaypointMesh key={i} part={key} geometry={models[key]} at={at} scale={scale} glow={glow} />
  ))}</group>;
}
