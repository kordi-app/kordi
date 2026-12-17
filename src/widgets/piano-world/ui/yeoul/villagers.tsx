"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTranslations } from "next-intl";
import { MathUtils, type Mesh, type Sprite, type Vector3 } from "three";
import { VILLAGERS } from "../../engine/interactables";
import { bankHeight } from "../../engine/yeoul";
import { useLabelTexture } from "../label-texture";
import { makeSceneMeshesHook } from "../scene-mesh-kit";

const useKit = makeSceneMeshesHook(
  "yeoul-keepers.glb",
  ["LumiHead", "LumiCoat", "MoaHead", "MoaCoat"],
  ["color"],
);

function Villager({
  npc,
  kit,
  player,
}: {
  npc: keyof typeof VILLAGERS;
  kit: NonNullable<ReturnType<typeof useKit>>;
  player: Vector3;
}) {
  const t = useTranslations("home.world.villageShop");
  const { x, z } = VILLAGERS[npc];
  const lumi = npc === "lumi";
  const yaw = lumi ? 0.34 : -0.57;
  const head = useRef<Mesh>(null);
  const label = useRef<Sprite>(null);
  const { texture, aspect } = useLabelTexture(t(npc), { nameTag: true });
  useFrame(({ clock }, dt) => {
    if (!head.current || !label.current) return;
    const dx = player.x - x,
      dz = player.z - z;
    const distance = dx * dx + dz * dz;
    label.current.visible = distance < 14 * 14;
    if (distance > 18 * 18) return;
    const angle = Math.atan2(dx, dz) - yaw;
    const turn = distance < 6 * 6 && Math.cos(angle) > -0.15 ? MathUtils.clamp(angle, -0.6, 0.6) : 0;
    head.current.rotation.y = MathUtils.damp(head.current.rotation.y, turn, 5, dt);
    head.current.position.y = 0.019 * Math.sin(clock.elapsedTime * 2 + (lumi ? 0 : 2));
  });
  return (
    <group name={npc} position={[x, bankHeight(x, z), z]} rotation-y={yaw}>
      <mesh geometry={lumi ? kit.LumiCoat : kit.MoaCoat} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      <mesh geometry={lumi ? kit.LumiHead : kit.MoaHead} ref={head} castShadow>
        <meshStandardMaterial vertexColors roughness={0.76} />
      </mesh>
      <sprite ref={label} position={[0, lumi ? 3.38 : 3.12, 0]} scale={[aspect * 0.46, 0.46, 1]}>
        <spriteMaterial map={texture} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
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
