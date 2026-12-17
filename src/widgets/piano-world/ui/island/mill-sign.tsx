import { CanvasTexture, SRGBColorSpace } from "three";
import { MILL_SIGN } from "../../engine/island";
import { PaintedMaterial } from "./shared";

function signFace() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#624130";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "#8b5e3f";
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 10);
    ctx.bezierCurveTo(140, i * 9, 230, i * 12, 512, i * 10);
    ctx.stroke();
  }
  ctx.fillStyle = "#26524d";
  ctx.fillRect(12, 12, 488, 136);
  ctx.strokeStyle = "#f2cc84";
  ctx.lineWidth = 4;
  ctx.strokeRect(15, 15, 482, 130);
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(115, 81, 47, 0, 2 * Math.PI);
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    ctx.beginPath();
    ctx.moveTo(115, 81);
    ctx.lineTo(115 + 54 * Math.cos(a), 81 + 54 * Math.sin(a));
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff0b7";
  ctx.stroke(
    new Path2D("M192 81L246 34L300 81 M205 75V124H286V75 M235 124V94H256V124 M343 80H451 M416 45L451 80L416 115"),
  );
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The mill's crest is visible from the existing path to the sleeping statue. */
export function MillSign() {
  return (
    <group position={[MILL_SIGN.x, 0, MILL_SIGN.z]} rotation-y={-0.26}>
      <mesh castShadow position-y={0.93}>
        <cylinderGeometry args={[0.095, 0.136, 1.86, 9]} />
        <meshStandardMaterial color="#68422b" />
      </mesh>
      <mesh castShadow rotation-x={-0.32} position={[0, 1.53, 0.295]}>
        <boxGeometry args={[2.22, 0.73, 0.14]} />
        <PaintedMaterial paint={signFace} roughness={0.9} />
      </mesh>
    </group>
  );
}
