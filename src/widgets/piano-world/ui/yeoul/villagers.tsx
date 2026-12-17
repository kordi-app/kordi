"use client";

import { useContext, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTranslations } from "next-intl";
import type { Group, Sprite, Vector3 } from "three";
import { VILLAGERS } from "../../engine/interactables";
import { bankHeight, worktables } from "../../engine/yeoul";
import { useWorldMotion } from "../hooks/use-world-motion";
import { useLabelTexture } from "../label-texture";
import { makeSceneMeshesHook } from "../scene-mesh-kit";
import { Conversation, type Keeper } from "./conversation";
import { keeperPose, moveKeeper } from "./keeper-motion";

const useKit = makeSceneMeshesHook(
  "yeoul-keepers.glb",
  [
    "LumiBoots", "LumiCoat", "LumiHead", "LumiEyes", "LumiRight", "LumiLeft", "LumiTable",
    "MoaBoots", "MoaCoat", "MoaHead", "MoaEyes", "MoaRight", "MoaLeft", "MoaTable",
  ],
  ["color"],
);

function Villager({ npc, kit, player }: {
  npc: Keeper;
  kit: NonNullable<ReturnType<typeof useKit>>;
  player: Vector3;
}) {
  const t = useTranslations("home.world.villageShop");
  const { x, z } = VILLAGERS[npc];
  const table = worktables[npc];
  const lumi = npc === "lumi";
  const name = lumi ? "Lumi" : "Moa";
  const yaw = lumi ? .34 : -.57;
  const eyeY = lumi ? 1.637 : 1.604;
  const chest = useRef<Group>(null);
  const head = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const label = useRef<Sprite>(null);
  const pose = useRef(keeperPose());
  const motion = useWorldMotion();
  const conversation = useContext(Conversation);
  const { texture, aspect } = useLabelTexture(t(npc), { nameTag: true });
  useFrame((_, dt) => {
    if (!chest.current || !head.current || !eyes.current || !left.current || !right.current || !label.current) return;
    const dx = player.x - x, dz = player.z - z;
    const distance = dx * dx + dz * dz;
    label.current.visible = conversation !== npc && distance < 14 * 14;
    if (distance > 18 * 18 && !pose.current.near) return;
    const p = pose.current;
    moveKeeper(p, npc, player, yaw, conversation, motion.matches, dt);
    chest.current.rotation.set(p.lean, p.chest, -p.tilt * .22, "YXZ");
    head.current.rotation.set(p.pitch, p.turn, p.tilt, "YXZ");
    eyes.current.scale.y = p.eyes;
    left.current.rotation.set(p.left, 0, p.wave, "ZXY");
    right.current.rotation.set(p.right, 0, lumi ? p.right * .44 : p.right * .93, "ZXY");
  });

  // The GLB is also shown assembled in Studio. Offset the meshes back
  // from each joint so its rest pose is identical in both views.
  return (
    <>
      <mesh position={[table.x, bankHeight(table.x, table.z), table.z]} rotation-y={yaw} geometry={kit[`${name}Table`]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={.8} />
      </mesh>
      <group name={npc} position={[x, bankHeight(x, z), z]} rotation-y={yaw} scale={lumi ? .94 : .9}>
        <mesh geometry={kit[`${name}Boots`]} castShadow receiveShadow>
          <meshStandardMaterial vertexColors />
        </mesh>
        <group ref={chest} position-y={.24}>
          <mesh geometry={kit[`${name}Coat`]} position-y={-.24} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={.7} />
          </mesh>
          <group ref={head} position-y={.98}>
            <mesh geometry={kit[`${name}Head`]} position-y={-1.22} castShadow>
              <meshStandardMaterial vertexColors roughness={.76} />
            </mesh>
            <group ref={eyes} position-y={eyeY - 1.22}>
              <mesh geometry={kit[`${name}Eyes`]} position-y={-eyeY}>
                <meshStandardMaterial vertexColors roughness={.54} />
              </mesh>
            </group>
          </group>
          {([-1, 1] as const).map(side => (
            <group key={side} ref={side < 0 ? right : left} position={[side * .517, .76, .105]}>
              <mesh position={[-side * .517, -1, -.105]} geometry={kit[`${name}${side < 0 ? "Right" : "Left"}`]} castShadow>
                <meshStandardMaterial vertexColors roughness={.65} />
              </mesh>
            </group>
          ))}
        </group>
        <sprite ref={label} position={[0, lumi ? 3.38 : 3.12, 0]} scale={[aspect * .48, .48, 1]}>
          <spriteMaterial map={texture} depthWrite={false} toneMapped={false} />
        </sprite>
      </group>
    </>
  );
}

export function Villagers({ player }: { player: Vector3 }) {
  const kit = useKit();
  if (!kit) return null;
  return (
    <>
      <Villager npc="lumi" player={player} kit={kit} />
      <Villager npc="apothecary" player={player} kit={kit} />
    </>
  );
}
