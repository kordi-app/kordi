"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { PortalDef } from "../engine/regions";

/** The gate: an upright oval, taller than Kordi, standing just off the floor. */
const GATE_WIDTH = 1.5;
const GATE_HEIGHT = 2.5;
const GATE_CENTER_Y = GATE_HEIGHT / 2 + 0.1;
const SPARK_COUNT = 28;
/** How much of the camera's downward angle the gate leans back to meet (0–1). */
const GATE_LEAN = 0.65;

/** Deterministic 0–1 noise per index (render must stay pure, so no Math.random here). */
function hash(i: number, salt: number) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * A swirl: bright core fading out, with curved spiral arms. Drawn white so
 * the material colour tints it per portal.
 */
function makeSwirlTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;

  const core = ctx.createRadialGradient(c, c, 0, c, c, c);
  core.addColorStop(0, "rgba(255,255,255,0.95)");
  core.addColorStop(0.35, "rgba(255,255,255,0.45)");
  core.addColorStop(0.8, "rgba(255,255,255,0.12)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // spiral arms
  ctx.lineCap = "round";
  for (let arm = 0; arm < 4; arm++) {
    const offset = (arm / 4) * Math.PI * 2;
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.01) {
      const angle = offset + t * Math.PI * 2.4;
      const radius = 8 + t * (c - 14);
      const x = c + Math.cos(angle) * radius;
      const y = c + Math.sin(angle) * radius;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 7;
    ctx.stroke();
  }

  // Fine ribbons sit just inside the broad spiral arms, giving the opening
  // a softer trail towards the edge instead of one thick painted line.
  for (let arm = 0; arm < 6; arm++) {
    const offset = (arm / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    for (let i = 0; i <= 70; i++) {
      const t = i / 70;
      const a = offset + t * Math.PI * 2.7;
      const r = 15 + t * (c - 21);
      const x = c + Math.cos(a) * r;
      const y = c + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.26)";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // fade the square's corners so only a soft disc remains
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(c, c, c * 0.6, c, c, c);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.center.set(0.5, 0.5);
  return texture;
}

/** Soft round glow for the floor pool and the sparks. */
function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.4, "rgba(255,255,255,0.5)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** A feathered edge with an inset crest for the destination, baked into the same plane. */
function makeEdgeTexture(to: PortalDef["to"], hidden?: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const edge = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  edge.addColorStop(0, "rgba(255,255,255,0.12)");
  edge.addColorStop(0.55, "rgba(255,255,255,0.16)");
  edge.addColorStop(0.77, "rgba(255,255,255,0.56)");
  edge.addColorStop(0.87, "rgba(255,255,255,0.46)");
  edge.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 128, 128);
  if (!hidden) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (const angle of [0, Math.PI]) {
      ctx.beginPath();
      ctx.arc(64, 64, 57, angle - 1.22, angle + 1.22);
      ctx.stroke();
    }
    const emblems: Partial<Record<PortalDef["to"], string>> = {
      pasture: "M58 13C61 11 58 4 64 4C70 4 67 11 70 13Z M62 16Q64 18 66 16 M64 2V4",
      meadow: "M64 7C55 0 73 0 64 7 M67 10C74 1 76 18 67 10 M64 13C73 21 55 21 64 13 M61 10C52 18 54 1 61 10 M62 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
      yeoul: "M56 10A8 8 0 1 0 72 10A8 8 0 1 0 56 10 M56 10H72 M64 2V18 M58 4L70 16 M58 16L70 4",
      hall: "M52 15V5H76V15Z M58 5V11 M64 5V11 M70 5V11",
      cathedral: "M49 15L60 9L64 2L68 9L79 15L64 12Z",
      lounge: "M53 13Q63 18 74 13 M56 7H72Q69 17 56 12Z M62 4L61 2 M67 4L66 2",
      neon: "M52 10H58L65 2L62 10H70L61 18L64 12H52",
      clouds: "M51 13Q45 7 56 7Q64 -2 71 7Q82 6 77 13Z",
      night: "M69 3C51 1 51 18 71 14Q57 11 69 3Z",
      ruins: "M52 14L54 6L60 10L64 2L68 10L74 6L76 14Z",
      lagoon: "M48 13Q56 2 64 10T80 7 M52 16Q56 11 64 14T76 13",
      clockwork: "M54 10A10 7 0 1 0 74 10A10 7 0 1 0 54 10 M64 5V10L70 12",
      symphony: "M53 14H58V6L74 3V12H69 M58 9L74 6",
    };
    if (emblems[to]) ctx.stroke(new Path2D(emblems[to]));
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Swirl layers stacked front-to-back inside the gate. Each turns at its own
 * speed and sits at its own depth, so moving around the portal shows real
 * parallax — it reads as a volume of light rather than a picture of one.
 */
const LAYERS = [
  { z: -0.2, scale: 1, speed: 0.7, opacity: 0.16 },
  { z: -0.07, scale: 0.88, speed: -1.1, opacity: 0.22 },
  { z: 0.07, scale: 0.74, speed: 1.6, opacity: 0.28 },
  { z: 0.2, scale: 0.58, speed: -2.2, opacity: 0.34 },
] as const;
const ORBIT_COUNT = 26;

/**
 * A see-through vortex standing upright: stacked counter-rotating swirl
 * layers, a soft halo behind, motes orbiting around it in depth, sparks
 * rising inside, and light pooling on the floor. The crest sits on the rim.
 */
export function Portal({ portal, glow }: { portal: PortalDef; glow: boolean }) {
  const gate = useRef<THREE.Group>(null);
  const layers = useRef<(THREE.Mesh | null)[]>([]);
  const halo = useRef<THREE.Mesh>(null);
  const pool = useRef<THREE.Mesh>(null);
  const core = useRef<THREE.Mesh>(null);
  const sparks = useRef<THREE.Points>(null);
  const orbit = useRef<THREE.Points>(null);
  const scratch = useRef(new THREE.Vector3());
  // normal blending on light regions needs more opacity to read as light at all
  const fade = (portal.hidden ? .8 : 1) * (glow ? 1 : 1.9);

  const assets = useMemo(() => {
    const swirl = makeSwirlTexture();
    // each layer needs its own texture so it can spin independently
    const swirls = LAYERS.map((_, i) => (i === 0 ? swirl : swirl.clone()));
    const glowTexture = makeGlowTexture();
    const edgeTexture = makeEdgeTexture(portal.to, portal.hidden);

    const positions = new Float32Array(SPARK_COUNT * 3);
    const speeds = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      positions[i * 3] = (hash(i, 1) - 0.5) * GATE_WIDTH * 0.8;
      positions[i * 3 + 1] = hash(i, 2) * GATE_HEIGHT;
      positions[i * 3 + 2] = (hash(i, 3) - 0.5) * 0.4;
      speeds[i] = 0.5 + hash(i, 4) * 0.8;
    }
    const sparkGeometry = new THREE.BufferGeometry();
    sparkGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const orbitGeometry = new THREE.BufferGeometry();
    orbitGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ORBIT_COUNT * 3), 3));
    const orbitPhase = Float32Array.from({ length: ORBIT_COUNT }, (_, i) => hash(i, 5) * Math.PI * 2);

    return { swirls, glowTexture, edgeTexture, sparkGeometry, speeds, orbitGeometry, orbitPhase };
  }, [portal.to, portal.hidden]);

  useEffect(
    () => () => {
      assets.swirls.forEach((t) => t.dispose());
      assets.glowTexture.dispose();
      assets.edgeTexture.dispose();
      assets.sparkGeometry.dispose();
      assets.orbitGeometry.dispose();
    },
    [assets],
  );

  useFrame(({ clock, camera }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    // Face the camera: turn fully toward it, and lean back part of the way —
    // the camera looks down from above, and an untilted oval would read as a
    // squashed circle, while a fully flat billboard would stop feeling grounded
    if (gate.current) {
      const world = gate.current.getWorldPosition(scratch.current);
      const dx = camera.position.x - world.x;
      const dz = camera.position.z - world.z;
      const pitch = Math.atan2(camera.position.y - world.y, Math.hypot(dx, dz));
      gate.current.rotation.set(-pitch * GATE_LEAN, Math.atan2(dx, dz), 0, "YXZ");
    }

    layers.current.forEach((mesh, i) => {
      const map = (mesh?.material as THREE.MeshBasicMaterial | undefined)?.map;
      if (map) map.rotation += dt * LAYERS[i].speed;
    });

    const pulse = 1 + Math.sin(t * 2.6) * 0.05;
    if (halo.current) halo.current.scale.set(GATE_WIDTH * 2.1 * pulse, GATE_HEIGHT * 1.6 * pulse, 1);
    if (pool.current) pool.current.scale.set(pulse, pulse, 1);
    if (core.current) {
      const flare = 0.55 + Math.sin(t * 3.3) * 0.12 + Math.sin(t * 7.1) * 0.05;
      core.current.scale.set(flare, flare, 1);
    }

    // motes circling the gate, sweeping in front of and behind it
    if (orbit.current) {
      const attribute = orbit.current.geometry.getAttribute("position") as THREE.BufferAttribute;
      const array = attribute.array as Float32Array;
      for (let i = 0; i < ORBIT_COUNT; i++) {
        const angle = assets.orbitPhase[i] + t * (0.9 + (i % 3) * 0.25);
        array[i * 3] = Math.cos(angle) * GATE_WIDTH * 0.62;
        array[i * 3 + 1] = Math.sin(angle * 0.5 + assets.orbitPhase[i]) * GATE_HEIGHT * 0.42;
        array[i * 3 + 2] = Math.sin(angle) * 0.5;
      }
      attribute.needsUpdate = true;
    }

    if (!sparks.current) return;
    const attribute = sparks.current.geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    for (let i = 0; i < SPARK_COUNT; i++) {
      let y = array[i * 3 + 1] + assets.speeds[i] * dt;
      if (y > GATE_HEIGHT) {
        y = 0;
        array[i * 3] = (Math.random() - 0.5) * GATE_WIDTH * 0.8;
      }
      // narrow toward the oval's top and bottom so sparks stay inside it
      const along = (y - GATE_HEIGHT / 2) / (GATE_HEIGHT / 2);
      const halfWidth = (GATE_WIDTH / 2) * Math.sqrt(Math.max(0, 1 - along * along));
      array[i * 3] = THREE.MathUtils.clamp(array[i * 3], -halfWidth * 0.85, halfWidth * 0.85);
      array[i * 3 + 1] = y;
    }
    attribute.needsUpdate = true;
  });

  // Additive light only reads on dark backgrounds; on cream it washes to white
  const material = {
    transparent: true,
    depthWrite: false,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
    color: portal.color,
    side: THREE.DoubleSide,
  } as const;

  return (
    <group position={[portal.x, portal.y ?? 0, portal.z]}>
      {/* light pooling on the floor */}
      <mesh ref={pool} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[GATE_WIDTH * 1.8, GATE_WIDTH * 1.2]} />
        <meshBasicMaterial map={assets.glowTexture} {...material} opacity={0.5 * fade} />
      </mesh>

      <group ref={gate} position={[0, portal.hidden ? 2.26 : GATE_CENTER_Y, 0]}>
        <mesh position={[0, 0, -0.24]}>
          <planeGeometry args={[GATE_WIDTH * 1.12, GATE_HEIGHT * 1.12]} />
          <meshBasicMaterial map={assets.edgeTexture} {...material} opacity={0.46 * fade} />
        </mesh>
        {/* soft halo behind, so the light seems to spill outward */}
        <mesh ref={halo} position={[0, 0, -0.32]}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={assets.glowTexture} {...material} opacity={0.32 * fade} />
        </mesh>
        {/* stacked swirl layers, each at its own depth and speed */}
        {LAYERS.map((layer, i) => (
          <mesh
            key={i}
            ref={(el) => {
              layers.current[i] = el;
            }}
            position={[0, 0, layer.z]}
            scale={[GATE_WIDTH * layer.scale, GATE_HEIGHT * layer.scale, 1]}
          >
            <circleGeometry args={[0.5, 48]} />
            <meshBasicMaterial map={assets.swirls[i]} {...material} opacity={layer.opacity * fade} />
          </mesh>
        ))}
        {/* a bright eye at the heart of the swirl */}
        <mesh ref={core} position={[0, 0, 0.26]}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={assets.glowTexture} {...material} opacity={0.5 * fade} />
        </mesh>
        {/* motes orbiting the gate in depth */}
        <points ref={orbit} geometry={assets.orbitGeometry}>
          <pointsMaterial map={assets.glowTexture} size={0.12} sizeAttenuation {...material} opacity={0.9 * fade} />
        </points>
        {/* sparks rising inside the gate */}
        <points ref={sparks} geometry={assets.sparkGeometry} position={[0, -GATE_HEIGHT / 2, 0]}>
          <pointsMaterial map={assets.glowTexture} size={0.12} sizeAttenuation {...material} opacity={0.75 * fade} />
        </points>
      </group>
    </group>
  );
}
