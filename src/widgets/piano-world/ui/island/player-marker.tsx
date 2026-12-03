import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useBuilt } from "./shared";

/** A small face printed over the foreground only where an opaque surface hides Kordi. */
export function PlayerMarker({ player }: { player: THREE.Vector3 }) {
  const sprite = useRef<THREE.Sprite>(null);
  const face = useBuilt(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.roundRect(10, 6, 44, 52, 22);
    ctx.fillStyle = "#f6f1e7";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#50483e";
    ctx.stroke();
    ctx.fillStyle = "#443e38";
    for (const x of [24, 40]) {
      ctx.beginPath();
      ctx.ellipse(x, 32, 2.7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  });
  useFrame(({ camera }) => {
    if (!sprite.current) return;
    const p = sprite.current.position;
    // Place the depth probe just in front of the avatar so its own face and clothing never trigger it.
    p.set(player.x, player.y + 1.16, player.z);
    p.lerp(camera.position, Math.min(1, 1.48 / p.distanceTo(camera.position)));
  });
  return (
    <sprite ref={sprite} scale={[0.67, 0.67, 1]} renderOrder={5}>
      <spriteMaterial map={face} transparent opacity={0.86} depthFunc={THREE.GreaterDepth}
        depthWrite={false} fog={false} toneMapped={false} />
    </sprite>
  );
}
