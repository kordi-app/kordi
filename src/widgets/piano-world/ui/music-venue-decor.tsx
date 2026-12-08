"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  CATHEDRAL_BELLS, CHAPEL_RESONATOR, CHAPEL_SHELTERS, ECHO_ALCOVE, JAZZ_SPOTS, JAZZ_TRIO,
  LOUNGE_COUNTER, LOUNGE_CRATES, LOUNGE_RECORDS, LOUNGE_REPLY, MURAL_PADS, NEON_MURAL_WALL, NEON_SEQUENCE, NEON_TRACK_COLORS,
  STREET_VIGNETTES, chapelPlay, loungePlay, muralPlay, neonCell, neonLoop, streetTouches,
} from "../engine/venue-play";
import { NEON_STOPS } from "../engine/neon-stops";
import { decorFor } from "../engine/decor";
import type { RegionId } from "../engine/regions";
import { useNeonVenueMeshes, type MusicVenueMeshes } from "./music-venue-assets";

type Meshes = MusicVenueMeshes;
type Venue = Extract<RegionId, "neon" | "cathedral" | "lounge">;
type Spot = { x: number; z: number };

export function BatchedFixture({ geometry, spots, shade, name = "blender-venue-fixtures" }: {
  geometry: THREE.BufferGeometry; spots: readonly Spot[]; shade?: number; name?: string;
}) {
  const batch = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = batch.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < spots.length; i++) {
      const { x, z } = spots[i];
      mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [geometry, spots]);
  return <instancedMesh name={name} ref={batch} args={[geometry, undefined, spots.length]} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={shade ?? 0.78} />
  </instancedMesh>;
}
const CHAPEL_COLUMNS = decorFor("cathedral");
const LOUNGE_LAMPS = decorFor("lounge");

export function MusicVenueDecor({ region, models }: { region: Venue; models: Meshes | null }) {
  if (region === "neon") return <><SidewalkSequencer models={models} /><PixelMural models={models} /><StreetVignettes /></>;
  if (region === "cathedral") return <>
    {models?.Chapel_Column && <BatchedFixture geometry={models.Chapel_Column} spots={CHAPEL_COLUMNS} />}
    {models && <mesh geometry={models.Chapel_Glass_Wall} position={[0, 0, -21.9]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.76} side={THREE.DoubleSide} />
    </mesh>}
    <ChapelBells models={models} /><EchoAlcove models={models} />
  </>;
  return <>
    {models?.Jazz_Lamp && <BatchedFixture name="Jazz_Lamp" geometry={models.Jazz_Lamp} spots={LOUNGE_LAMPS} shade={0.6} />}
    {models && <mesh name="Jazz_Backdrop" geometry={models.Jazz_Backdrop} position={[0, 0, -14.4]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.75} />
    </mesh>}
    <JazzTrio models={models} />
  </>;
}

export function NeonVenuePropPreview({ piece }: { piece: "sequencer" | "mural" }) {
  const models = useNeonVenueMeshes();
  return piece === "sequencer" ? <SidewalkSequencer models={models} /> : <PixelMural models={models} />;
}

function SidewalkSequencer({ models }: { models: Meshes | null }) {
  const pads = useRef<THREE.InstancedMesh>(null);
  const strip = useRef<THREE.Group>(null);
  const colors = useMemo(() => NEON_TRACK_COLORS.map((c) => new THREE.Color(c)), []);
  const temp = useMemo(() => new THREE.Color(), []);
  const last = useRef({ step: -2, pattern: -1 });

  useLayoutEffect(() => {
    const mesh = pads.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    for (let track = 0; track < 3; track++) {
      for (let beat = 0; beat < 8; beat++) {
        const cell = neonCell(track, beat);
        mesh.setMatrixAt(track * 8 + beat, matrix.makeTranslation(cell.x, 0.093, cell.z));
        mesh.setColorAt(track * 8 + beat, colors[track]);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [colors]);

  useFrame(() => {
    const mesh = pads.current;
    if (!mesh) return;
    const pattern = neonLoop.masks[0] | (neonLoop.masks[1] << 8) | (neonLoop.masks[2] << 16);
    const step = neonLoop.step;
    if (pattern === last.current.pattern && step === last.current.step) return;
    last.current = { step, pattern };
    for (let track = 0; track < 3; track++) {
      for (let beat = 0; beat < 8; beat++) {
        const on = (neonLoop.masks[track] & (1 << beat)) !== 0;
        temp.copy(colors[track]).multiplyScalar(on ? (step === beat ? 1.62 : 0.85) : (beat === step ? 0.39 : 0.19));
        mesh.setColorAt(track * 8 + beat, temp);
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (strip.current) {
      strip.current.visible = step >= 0;
      if (step >= 0) strip.current.position.x = neonCell(1, step).x;
    }
  });
  return <group name="Sidewalk loop">
    {models && <mesh name="Neon_Sequencer_Bed" geometry={models.Neon_Sequencer_Bed} position={[NEON_SEQUENCE.x, -0.10, NEON_SEQUENCE.z]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.7} />
    </mesh>}
    <instancedMesh ref={pads} args={[undefined, undefined, 24]} renderOrder={1}>
      <boxGeometry args={[0.98, 0.058, 0.83]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
    <group ref={strip} visible={false} position={[0, 0, NEON_SEQUENCE.z]}>
      {[-1.84, 1.84].map((z) => <mesh key={z} position={[0, 0.102, z]}>
        <boxGeometry args={[0.70, 0.045, 0.043]} />
        <meshBasicMaterial color="#f6e7c8" toneMapped={false} />
      </mesh>)}
    </group>
  </group>;
}

const MURAL_PATTERNS = [
  ["00100","01110","11111","00100","00100","00100","00000","00000"],
  ["01110","11111","11111","01110","00100","01110","00100","00000"],
  ["10001","01010","00100","11111","00100","01010","10001","00000"],
  ["00110","01001","10001","10000","10011","01001","00110","00000"],
] as const;

function PixelMural({ models }: { models: Meshes | null }) {
  const board = useRef<THREE.InstancedMesh>(null);
  const swatches = useMemo(() => MURAL_PADS.map(({ color }) => new THREE.Color(color)), []);
  const last = useRef(-1);
  const temp = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const mesh = board.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    for (let stripe = 0; stripe < 5; stripe++) {
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 5; col++) {
          const i = stripe * 40 + row * 5 + col;
          matrix.makeTranslation((stripe - 2) * 1.64 + (col - 2) * 0.303, 2.92 - row * 0.29, 0.016);
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, swatches[stripe]);
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [swatches]);
  useFrame(() => {
    const mesh = board.current;
    if (!mesh) return;
    const stamp = muralPlay.tiles.reduce((mask, cell, i) => mask | (cell << (2 * i)), 0);
    if (stamp === last.current) return;
    last.current = stamp;
    for (let stripe = 0; stripe < 5; stripe++) {
      const tile = (muralPlay.tiles[stripe] + stripe) % MURAL_PATTERNS.length;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 5; col++) {
          const on = MURAL_PATTERNS[tile][row][col] === "1";
          const hue = swatches[(stripe + muralPlay.tiles[stripe]) % swatches.length];
          mesh.setColorAt(stripe * 40 + row * 5 + col, temp.copy(hue).multiplyScalar(on ? 0.97 : 0.11));
        }
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <group name="Pixel mural">
    <group position={[NEON_MURAL_WALL.x, 0, NEON_MURAL_WALL.z]}>
      {models && <mesh name="Neon_Mural_Bevel" geometry={models.Neon_Mural_Bevel}>
        <meshStandardMaterial vertexColors roughness={0.63} />
      </mesh>}
      <instancedMesh ref={board} args={[undefined, undefined, 200]}>
        <boxGeometry args={[0.264, 0.25, 0.045]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
    {MURAL_PADS.map((pad) => <ContactMedallion key={pad.x} at={pad} color={pad.color} radius={pad.r} />)}
  </group>;
}

function StreetVignettes() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const kinds = ["neonNoodles", "neonRecords", "neonPier"] as const;
  useFrame(() => {
    const now = performance.now();
    for (let i = 0; i < kinds.length; i++) {
      const group = refs.current[i];
      if (!group) continue;
      const age = (now - streetTouches[kinds[i]]) / 1000;
      group.visible = age >= 0 && age < 2.4;
      if (!group.visible) continue;
      for (let j = 0; j < group.children.length; j++) {
        const child = group.children[j] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        const t = Math.max(0, age - j * 0.11);
        child.material.opacity = Math.max(0, 0.64 - t * 0.25);
        child.position.y = (i === 2 ? 0.065 : 1.3) + (i === 2 ? 0 : t * (i === 0 ? 0.81 : 0.54)) + j * 0.07;
        child.scale.setScalar(i === 2 ? 0.55 + t * 2.1 + j * 0.29 : 0.65 + t * 0.56);
      }
    }
  });
  return kinds.map((kind, i) => {
    const { x, z } = NEON_STOPS[kind];
    return <group key={kind} ref={(node) => { refs.current[i] = node; }} position={[x, 0, z + (i === 2 ? 1.45 : 0.27)]}
      visible={false} name={`Street answer ${kind}`}>
      {[0, 1, 2, 3].map((n) => <mesh key={n} position={[(n - 1.5) * (i === 2 ? 0.05 : 0.22), 0, 0]}
        rotation={i === 2 ? [-Math.PI / 2, 0, 0] : [0, 0, 0.13 * n]}>
        {i === 2 ? <ringGeometry args={[0.43, 0.49, 24]} /> : <octahedronGeometry args={[0.085, 0]} />}
        <meshBasicMaterial color={STREET_VIGNETTES[kind].color} opacity={0} transparent depthWrite={false} />
      </mesh>)}
    </group>;
  });
}

function ContactMedallion({ at, color, radius }: { at: Spot; color: string; radius: number }) {
  return <group position={[at.x, 0.028, at.z]} rotation={[-Math.PI / 2, 0, 0]}>
    <mesh>
      <circleGeometry args={[radius, 20]} />
      <meshStandardMaterial color={color} roughness={0.86} />
    </mesh>
    <mesh position={[0, 0, 0.006]}>
      <ringGeometry args={[radius * 0.76, radius * 0.90, 20]} />
      <meshBasicMaterial color="#fff1d6" transparent opacity={0.69} depthWrite={false} />
    </mesh>
    <mesh position={[0, 0, 0.01]} rotation={[0, 0, Math.PI / 4]}>
      <planeGeometry args={[radius * 0.47, radius * 0.47]} />
      <meshBasicMaterial color="#f6efe8" opacity={0.87} transparent depthWrite={false} />
    </mesh>
  </group>;
}

function ChapelBells({ models }: { models: Meshes | null }) {
  const bells = useRef<(THREE.Group | null)[]>([]);
  const glass = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    for (let i = 0; i < 3; i++) {
      const t = now - chapelPlay.bells[i];
      const age = Number.isFinite(t) ? t : 99;
      const bloom = Math.exp(-age * 0.68);
      const bell = bells.current[i];
      const glow = glass.current[i];
      if (bell) bell.rotation.z = age < 5 ? Math.sin(age * 7.7) * bloom * 0.28 : 0;
      if (glow) glow.opacity = 0.10 + bloom * 0.57;
    }
  });
  return <group name="Chapel ringing court">
    {CHAPEL_SHELTERS.map((base, i) => {
      const spot = CATHEDRAL_BELLS[i];
      return <group key={spot.note}>
        <ContactMedallion at={spot} color={spot.color} radius={spot.r * 0.8} />
        <group position={[base.x, 0, base.z]}>
          {models && <mesh geometry={models.Chapel_Belfry} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.89} />
          </mesh>}
          <group ref={(node) => { bells.current[i] = node; }} position={[0, 1.79, -0.18]}>
            {models ? <mesh geometry={models.Chapel_Bell}>
              <meshStandardMaterial vertexColors metalness={0.38} roughness={0.43} />
            </mesh> : <mesh><coneGeometry args={[0.51, 0.84, 16]} /><meshStandardMaterial color="#b89369" /></mesh>}
          </group>
          <mesh position={[0, 0.027, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.73, 1.53, 32]} />
            <meshBasicMaterial ref={(node) => { glass.current[i] = node; }} transparent depthWrite={false} color={spot.color} />
          </mesh>
        </group>
      </group>;
    })}
  </group>;
}

function EchoAlcove({ models }: { models: Meshes | null }) {
  const panes = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const shades = ["#7addff", "#ee8cff", "#ffd37e", "#89efc7", "#cfa7ff", "#95beff"];
  useFrame(({ clock }) => {
    const age = clock.elapsedTime - chapelPlay.echoAt;
    for (let i = 0; i < panes.current.length; i++) {
      const pane = panes.current[i];
      if (pane) pane.opacity = 0.12 + (age >= i * 0.31 && age < i * 0.31 + 1.25 ? 0.76 * Math.exp(-(age - i * 0.31) * 1.8) : 0);
    }
  });
  return <group name="Whisper alcove">
    <ContactMedallion at={ECHO_ALCOVE} color="#d6c1f5" radius={1.0} />
    <group position={[CHAPEL_RESONATOR.x, 0, CHAPEL_RESONATOR.z]}>
      {models && <mesh geometry={models.Chapel_Alcove} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.78} /></mesh>}
      {shades.map((color, i) => <mesh key={color} position={[(i - 2.5) * 0.245, 0.84, 0.17]}>
        <boxGeometry args={[0.085, 0.54, 0.028]} />
        <meshBasicMaterial ref={(node) => { panes.current[i] = node; }} color={color} transparent opacity={0.12} depthWrite={false} />
      </mesh>)}
    </group>
  </group>;
}

const TRIO_PARTS = ["Jazz_Bass", "Jazz_Drums", "Jazz_Rhodes"] as const;

function JazzTrio({ models }: { models: Meshes | null }) {
  const lights = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const answer = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < 3; i++) {
      const light = lights.current[i];
      if (!light) continue;
      const featured = loungePlay.mix === JAZZ_SPOTS[i].id;
      light.opacity = (featured ? 0.72 : loungePlay.mix === "room" ? 0.32 : 0.16) + 0.05 * Math.sin(t * 2 + i);
    }
    if (answer.current) {
      const age = t - loungePlay.replyAt;
      answer.current.opacity = 0.20 + (age >= 0 ? Math.exp(-age * 0.72) * 0.68 : 0);
    }
  });
  return <group name="After Hours trio">
    {JAZZ_SPOTS.map((spot) => <ContactMedallion key={spot.id} at={spot} color={spot.color} radius={spot.r * 0.79} />)}
    {JAZZ_TRIO.map((spot, i) => <group key={i} position={[spot.x, 0, spot.z]}>
      {models && <>
        <mesh name="Jazz_Stage" geometry={models.Jazz_Stage} receiveShadow><meshStandardMaterial vertexColors roughness={0.84} /></mesh>
        <mesh name={TRIO_PARTS[i]} geometry={models[TRIO_PARTS[i]]} position={[0, 0.12, 0]}
          castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.53} /></mesh>
      </>}
      <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.57, 0.79, 24]} />
        <meshBasicMaterial ref={(node) => { lights.current[i] = node; }} color={JAZZ_SPOTS[i].color} transparent depthWrite={false} />
      </mesh>
    </group>)}
    {LOUNGE_RECORDS.map((record, i) => (
      <group key={record.style} name={`Records: ${record.style}`}>
        <ContactMedallion at={record} color={record.color} radius={record.r * 0.9} />
        {models && <mesh name="Jazz_Record_Crate" geometry={models.Jazz_Record_Crate} position={[LOUNGE_CRATES[i].x, 0, LOUNGE_CRATES[i].z]} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.78} />
        </mesh>}
      </group>
    ))}
    {models && <mesh name="Jazz_Bar" geometry={models.Jazz_Bar} position={[LOUNGE_COUNTER.x, 0, LOUNGE_COUNTER.z]} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.62} />
    </mesh>}
    <ContactMedallion at={LOUNGE_REPLY} color="#c37979" radius={1} />
    <mesh position={[LOUNGE_REPLY.x, 0.026, LOUNGE_REPLY.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.97, 1.27, 32]} />
      <meshBasicMaterial ref={answer} color="#ecc588" transparent depthWrite={false} opacity={0.2} />
    </mesh>
  </group>;
}
