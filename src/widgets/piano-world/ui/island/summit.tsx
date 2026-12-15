"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LOOKOUT, SUMMIT } from "../../engine/falls-trail";
import { PIANO, PIANO_KEYS, SCORE, summit } from "../../engine/summit";
import { SPRING } from "../../engine/summit-water";
import { useBuilt } from "./shared";
import { crystalGarden, forestWalk, pianoCabinet, springBasin, terraceGate } from "./summit-mesh";
import { Water } from "./water";

const IVORY = new THREE.Color("#ffebbe");
const EBONY = new THREE.Color("#302835");
const PLAYING = new THREE.Color("#69dfc9");
const NEXT = new THREE.Color("#ffb73d");
const matrix = new THREE.Matrix4();

function Keyboard() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const last = useRef("");
  function update() {
    const mesh = ref.current;
    if (!mesh) return;
    const state = [summit.note, summit.matched, summit.found, summit.open].join();
    if (last.current === state) return;
    last.current = state;
    PIANO_KEYS.forEach(({ x, z, w, d, top, black, midi }, i) => {
      const down = summit.note === midi;
      const guide = summit.found && !summit.open && midi === SCORE[summit.matched];
      mesh.setMatrixAt(
        i,
        matrix
          .makeScale(w - 0.033, black ? 0.18 : 0.11, d)
          .setPosition(x, top - (black ? 0.09 : 0.055) - (down ? 0.047 : 0), z),
      );
      mesh.setColorAt(i, down ? PLAYING : guide ? NEXT : black ? EBONY : IVORY);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  useLayoutEffect(update, []);
  useFrame(update);
  return (
    <instancedMesh args={[undefined, undefined, PIANO_KEYS.length]} ref={ref} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial roughness={0.47} />
    </instancedMesh>
  );
}

function manuscript() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 220;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const c = canvas.getContext("2d")!;
  let state = -1;
  function update() {
    const progress = summit.open ? SCORE.length : summit.found ? summit.matched : -1;
    if (progress === state) return;
    state = progress;
    c.fillStyle = "#ffedc6";
    c.fillRect(0, 0, 640, 220);
    c.strokeStyle = "#9b6138";
    c.lineWidth = 5;
    c.strokeRect(8, 8, 624, 204);
    c.fillStyle = "#b98c63";
    for (let j = 0; j < 5; j++) c.fillRect(34, 51 + j * 18, 572, 2);
    SCORE.forEach((midi, i) => {
      const x = 91 + i * 114,
        y = 123 - 9 * (midi - 60);
      c.fillStyle = i < progress ? "#168671" : "#55332a";
      c.beginPath();
      c.ellipse(x, y, 20, 14, -0.32, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x + 13, y - 62, 6, 61);
      c.font = "bold 52px Georgia";
      c.textAlign = "center";
      c.fillText(["C", "D", "E"][(midi - 60) / 2], x, 190);
    });
    texture.needsUpdate = true;
  }
  state = -2;
  update();
  return { texture, update, dispose: () => texture.dispose() };
}

function Score() {
  const paper = useBuilt(manuscript);
  const clue = useRef<THREE.Mesh>(null);
  const page = useRef<THREE.Mesh>(null);
  const cover = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!clue.current || !page.current || !cover.current) return;
    clue.current.visible = summit.found;
    page.current.visible = summit.found;
    cover.current.visible = !summit.found;
    paper.update();
  });
  return (
    <>
      <mesh ref={clue} position={[LOOKOUT.x, LOOKOUT.top + 3.43, LOOKOUT.z - 0.47]} rotation-x={-0.47}>
        <planeGeometry args={[3.3, 1.14]} />
        <meshBasicMaterial map={paper.texture} />
      </mesh>
      <group position={[PIANO.x, SUMMIT + 1.61, PIANO.z - 1.12]} rotation-x={-0.18}>
        <mesh ref={page}>
          <planeGeometry args={[4.84, 1.66]} />
          <meshBasicMaterial map={paper.texture} />
        </mesh>
        <mesh ref={cover}>
          <boxGeometry args={[4.56, 1.46, 0.09]} />
          <meshStandardMaterial color="#23615b" />
          {SCORE.map((midi, i) => (
            <mesh key={i} position={[(i - 2) * 0.76, (midi - 62) * 0.126, 0.07]}>
              <circleGeometry args={[0.135, 16]} />
              <meshBasicMaterial color="#ffe2a1" />
            </mesh>
          ))}
        </mesh>
      </group>
    </>
  );
}

export function Summit() {
  const basin = useBuilt(springBasin);
  const cabinet = useBuilt(pianoCabinet);
  const gate = useBuilt(terraceGate);
  const forest = useBuilt(forestWalk);
  const garden = useBuilt(crystalGarden);
  const land = useBuilt(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }));
  const surface = useBuilt(() => new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2).scale(SPRING.rx, 1, SPRING.rz));
  const stairs = useRef<THREE.Mesh>(null);
  const door = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!stairs.current || !door.current) return;
    stairs.current.visible = summit.open;
    door.current.visible = !summit.open;
  });
  return (
    <group name="Harp summit">
      <mesh geometry={basin} material={land} castShadow receiveShadow />
      <Water
        kind="pool"
        geometry={surface}
        shore={[SPRING.x, SPRING.z, SPRING.rx, SPRING.z - SPRING.rz]}
        position={[SPRING.x, SPRING.level, SPRING.z]}
      />
      <mesh geometry={cabinet} material={land} castShadow receiveShadow />
      <Keyboard />
      <Score />
      <mesh ref={door} geometry={gate} material={land} receiveShadow />
      <mesh ref={stairs} visible={false} geometry={forest} material={land} castShadow receiveShadow />
      <mesh geometry={garden} material={land} castShadow receiveShadow />
    </group>
  );
}
