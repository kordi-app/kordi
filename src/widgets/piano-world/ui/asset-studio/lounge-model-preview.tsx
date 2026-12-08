"use client";

import { useLoungeVenueMeshes, type VENUE_MODEL_PARTS } from "../music-venue-assets";

type LoungePart = (typeof VENUE_MODEL_PARTS.lounge)[number];

// The map spreads these across a room. The inspector stages one copy of each
// source mesh together so individual pieces can be selected without zooming out to the room.
const LOUNGE_DISPLAY: Record<LoungePart, [x: number, y: number, z: number]> = {
  Jazz_Backdrop: [0, 0, -2.7],
  Jazz_Stage: [-5.15, 0, -0.8],
  Jazz_Bass: [-5.15, 0.68, -0.8],
  Jazz_Drums: [-2.2, 0, -0.05],
  Jazz_Rhodes: [0.65, 0, 0.05],
  Jazz_Bar: [4.25, 0, -0.25],
  Jazz_Record_Crate: [1.55, 0, 2.1],
  Jazz_Lamp: [-6.9, 0, 1.2],
};

export function LoungeModelPreview() {
  const models = useLoungeVenueMeshes();
  if (!models) return null;
  return <group name="Jazz furnishings">
    {(Object.keys(LOUNGE_DISPLAY) as LoungePart[]).map((part) => <mesh key={part} name={part}
      geometry={models[part]} position={LOUNGE_DISPLAY[part]} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={part === "Jazz_Bar" ? 0.62 : 0.76} />
    </mesh>)}
  </group>;
}
