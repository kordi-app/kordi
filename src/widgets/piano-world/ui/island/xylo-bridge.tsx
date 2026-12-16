"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRIDGE_DEPTH, XYLO_BARS, XYLO_BAR_WIDTH, XYLO_SHARPS, XYLO_SHARP_WIDTH, type XyloBar } from "../../engine/island";
import { GOLD, WOOD, hash, mergeParts, paint, sinceHit, useBuilt } from "./shared";

const BAR_TAGS = XYLO_BARS.map((_, i) => `xylo:${i}`);
const SHARP_TAGS = XYLO_SHARPS.map((_, i) => `xylo-sharp:${i}`);
const BAR_THICKNESS = 0.14;
const BEVEL = 0.035;
/** The two rails each bar rests on, this far either side of the deck's centre line */
const RAIL_Z = BRIDGE_DEPTH / 2 - 0.35;
const FIRST_X = XYLO_BARS[0].x - 0.6;
const LAST_X = XYLO_BARS[XYLO_BARS.length - 1].x + 0.6;
const POST_Z = BRIDGE_DEPTH / 2 + 0.1;
const POST_HEIGHT = 1.2;

/** The sharps' lacquer: their neighbour's colour, deepened, so the upper row reads as its own */
const SHARP_SHADE = new THREE.Color("#2a1d14");
const sharpColor = (bar: XyloBar) => new THREE.Color(bar.color).lerp(SHARP_SHADE, 0.45).getStyle();
/** Under each sharp, a felt pad on each of the two naturals it spans (filling the gap down to them) */
const SHARP_PAD_OFFSET = 0.2;
/** The top of the natural bar under a point of the deck (the higher, where two meet) */
const naturalTopAt = (x: number) =>
  Math.max(...XYLO_BARS.filter((b) => Math.abs(b.x - x) <= XYLO_BAR_WIDTH / 2).map((b) => b.top), 0);

/** A bar with softened edges over the given footprint (centred, y = thickness). */
function barGeometry(width: number, depth: number) {
  const w = width / 2 - BEVEL;
  const d = depth / 2 - BEVEL;
  const shape = new THREE.Shape();
  shape.moveTo(-w, -d);
  shape.lineTo(w, -d);
  shape.lineTo(w, d);
  shape.lineTo(-w, d);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: BAR_THICKNESS - BEVEL * 2,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
  });
  // extruded along +z: stand it up so the thickness runs along y, centred
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -(BAR_THICKNESS - BEVEL * 2) / 2, 0);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + position.getX(i) / width, .5 - position.getZ(i) / depth);
  }
  return geometry;
}

/** One greyscale lacquer map lets each key keep its own colour and strike glow. */
function lacquer() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const satin = ctx.createLinearGradient(0, 0, 128, 0);
  for (const [t, c] of [[0, "#8c7065"], [.06, "#ffffff"], [.75, "#f5eee1"], [.94, "#ffffff"], [1, "#85665b"]] as const) {
    satin.addColorStop(t, c);
  }
  ctx.fillStyle = satin;
  ctx.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 57; i++) {
    const x = hash(i, 61) * 128, y = hash(i, 62) * 640 - 240;
    ctx.strokeStyle = i % 3 ? "#6d36241f" : "#ffffffa0";
    ctx.lineWidth = 1 + hash(i, 63) * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 10, y + 90, x - 8, y + 140, x + 2, y + 250);
    ctx.stroke();
  }
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#83513999";
  ctx.beginPath();
  ctx.roundRect(11, 16, 106, 480, 14);
  ctx.stroke();
  // A pair of carved diamonds echo the inlay along the piano.
  for (const y of [92, 420]) {
    ctx.beginPath();
    ctx.moveTo(35, y);
    ctx.lineTo(64, y - 12);
    ctx.lineTo(93, y);
    ctx.lineTo(64, y + 12);
    ctx.closePath();
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function pinGeometry() {
  return mergeParts([
    paint(new THREE.CylinderGeometry(.106, .116, .014, 12).translate(0, -.005, 0), "#70472a"),
    paint(new THREE.CylinderGeometry(.087, .098, .018, 12), "#f1cb79"),
    paint(new THREE.CylinderGeometry(.042, .059, .028, 6).translate(0, .016, 0), "#be883a"),
  ]);
}

/** Rope handrails sagging between the end posts on each side of the deck. */
function ropeGeometry() {
  const parts = [-1, 1].map((side) => {
    const z = side * POST_Z;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(FIRST_X, POST_HEIGHT - 0.08, z),
      new THREE.Vector3((FIRST_X * 3 + LAST_X) / 4, POST_HEIGHT - 0.26, z),
      new THREE.Vector3((FIRST_X + LAST_X) / 2, POST_HEIGHT - 0.32, z),
      new THREE.Vector3((FIRST_X + LAST_X * 3) / 4, POST_HEIGHT - 0.26, z),
      new THREE.Vector3(LAST_X, POST_HEIGHT - 0.08, z),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.035, 5, false);
  });
  return mergeParts(parts);
}

/** Brass pin caps bob through the lacquered deck as the bars ring. The two
 * rows share one draw call and use the same displacement as their bar. */
const PIN_Z = BRIDGE_DEPTH / 2 - 0.29;
const barDip = (t: number) => t < 0.6
  ? Math.sin(t * 30) * Math.exp(-t * 7) * 0.05 - Math.exp(-t * 9) * 0.05
  : 0;

function bridgeFrame() {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = side * (RAIL_Z + 0.34);
    const points = XYLO_BARS.map((bar) => new THREE.Vector3(bar.x, bar.top - BAR_THICKNESS - 0.1, z));
    const sweep = new THREE.CatmullRomCurve3(points);
    parts.push(paint(new THREE.TubeGeometry(sweep, 32, 0.115, 8, false), "#66452e"));
    parts.push(paint(new THREE.TubeGeometry(sweep, 32, 0.035, 6, false).translate(0, 0.068, side * 0.088), "#bc8b50"));
  }
  return mergeParts(parts);
}

/** End posts: a turned post with a collar and a brass ball on top. */
function postGeometry() {
  const profile = [
    [0.13, 0],
    [0.12, 0.08],
    [0.09, 0.12],
    [0.08, 0.9],
    [0.1, 0.95],
    [0.1, 1.02],
    [0.075, 1.06],
    [0.075, POST_HEIGHT - 0.02],
    [0.0, POST_HEIGHT],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const parts = [paint(new THREE.LatheGeometry(profile, 10), "#795139")];
  for (const y of [.12, .89, 1.03]) {
    parts.push(paint(new THREE.CylinderGeometry(.112, .121, .055, 10).translate(0, y, 0), "#efc676"));
  }
  for (let k = 0; k < 3; k++) {
    parts.push(paint(new THREE.TorusGeometry(.087, .022, 4, 10).rotateX(Math.PI / 2)
      .translate(0, 1.07 + k * .043, 0), k === 1 ? "#b58b5d" : "#efdbaf"));
  }
  return mergeParts(parts);
}

export function XyloBridge() {
  const grain = useBuilt(lacquer);
  const pin = useBuilt(pinGeometry);
  const bar = useBuilt(() => barGeometry(XYLO_BAR_WIDTH, BRIDGE_DEPTH));
  const sharpBar = useBuilt(() => barGeometry(XYLO_SHARP_WIDTH, XYLO_SHARPS[0].depth));
  const sharps = useRef<(THREE.Mesh | null)[]>([]);
  const sharpPads = useRef<THREE.InstancedMesh>(null);
  const rope = useBuilt(ropeGeometry);
  const post = useBuilt(postGeometry);
  const frame = useBuilt(bridgeFrame);
  const pins = useRef<THREE.InstancedMesh>(null);
  const pinMatrix = useRef(new THREE.Matrix4());
  const pinOffsets = useRef<number[]>([]);
  const bars = useRef<(THREE.Mesh | null)[]>([]);
  const rails = useRef<THREE.InstancedMesh>(null);
  const pads = useRef<THREE.InstancedMesh>(null);
  const posts = useRef<THREE.InstancedMesh>(null);
  const knobs = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    XYLO_BARS.forEach((b, i) => {
      pinOffsets.current[i] = 0;
      const railHeight = Math.max(0.05, b.top - BAR_THICKNESS);
      [-1, 1].forEach((side, k) => {
        pins.current?.setMatrixAt(i * 2 + k, m.makeTranslation(b.x, b.top + .012, side * PIN_Z));
        rails.current?.setMatrixAt(i * 2 + k, m.makeScale(XYLO_BAR_WIDTH + 0.12, railHeight, 0.18).setPosition(b.x, railHeight / 2, side * RAIL_Z));
        // a felt pad between rail and bar, so the bar can ring
        pads.current?.setMatrixAt(i * 2 + k, m.makeScale(XYLO_BAR_WIDTH * 0.55, 0.025, 0.22).setPosition(b.x, b.top - BAR_THICKNESS - 0.005, side * RAIL_Z));
      });
    });
    XYLO_SHARPS.forEach((b, i) => {
      [-1, 1].forEach((side, k) => {
        const x = b.x + side * SHARP_PAD_OFFSET;
        const floor = naturalTopAt(x);
        const gap = Math.max(0.02, b.top - BAR_THICKNESS - floor);
        sharpPads.current?.setMatrixAt(i * 2 + k, m.makeScale(0.16, gap, b.depth * 0.6).setPosition(x, floor + gap / 2, b.z));
      });
    });
    let k = 0;
    for (const x of [FIRST_X, LAST_X]) {
      for (const side of [-1, 1]) {
        posts.current?.setMatrixAt(k, m.makeTranslation(x, 0, side * POST_Z));
        knobs.current?.setMatrixAt(k, m.makeTranslation(x, POST_HEIGHT + 0.06, side * POST_Z));
        k++;
      }
    }
    for (const mesh of [pins.current, rails.current, pads.current, sharpPads.current, posts.current, knobs.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (mesh === pins.current && mesh.boundingSphere) mesh.boundingSphere.radius += .15;
    }
  }, []);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    let movedPins = false;
    XYLO_BARS.forEach((b, i) => {
      const mesh = bars.current[i];
      if (!mesh) return;
      const t = sinceHit(BAR_TAGS[i], now);
      // struck: dips and rings back up
      const dip = barDip(t);
      mesh.position.y = b.top - BAR_THICKNESS / 2 + dip;
      const pinMesh = pins.current;
      if (pinMesh && pinOffsets.current[i] !== dip) {
        pinMesh.setMatrixAt(i * 2, pinMatrix.current.makeTranslation(b.x, b.top + dip + 0.012, -PIN_Z));
        pinMesh.setMatrixAt(i * 2 + 1, pinMatrix.current.makeTranslation(b.x, b.top + dip + 0.012, PIN_Z));
        pinOffsets.current[i] = dip;
        movedPins = true;
      }
      (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = t < 1 ? 0.6 * Math.exp(-t * 3) : 0;
    });
    if (movedPins && pins.current) pins.current.instanceMatrix.needsUpdate = true;
    XYLO_SHARPS.forEach((b, i) => {
      const mesh = sharps.current[i];
      if (!mesh) return;
      const t = sinceHit(SHARP_TAGS[i], now);
      const dip = barDip(t);
      mesh.position.y = b.top - BAR_THICKNESS / 2 + dip;
      (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = t < 1 ? 0.6 * Math.exp(-t * 3) : 0;
    });
  });

  return (
    <group name="fishing-deck">
      <mesh geometry={frame} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.65} />
      </mesh>
      <instancedMesh ref={pins} args={[pin, undefined, XYLO_BARS.length * 2]}>
        <meshStandardMaterial vertexColors roughness={0.32} metalness={0.4} />
      </instancedMesh>
      {XYLO_BARS.map((b, i) => (
        <mesh
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          geometry={bar}
          position={[b.x, b.top - BAR_THICKNESS / 2, 0]}
          castShadow
          receiveShadow
        >
          {/* lacquered wood: a satin sheen, a touch of clearcoat-like gloss */}
          <meshStandardMaterial map={grain} color={b.color} emissive={b.color} emissiveIntensity={0} roughness={0.28} metalness={0.04} />
        </mesh>
      ))}
      {/* the upper row: the sharps, raised on their own rail over the deck's far side */}
      {XYLO_SHARPS.map((b, i) => (
        <mesh
          key={`sharp-${i}`}
          ref={(el) => {
            sharps.current[i] = el;
          }}
          geometry={sharpBar}
          position={[b.x, b.top - BAR_THICKNESS / 2, b.z]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial map={grain} color={sharpColor(b)} emissive={b.color} emissiveIntensity={0} roughness={0.26} metalness={0.06} />
        </mesh>
      ))}
      <instancedMesh ref={sharpPads} args={[undefined, undefined, XYLO_SHARPS.length * 2]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#7a2f3a" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={rails} args={[undefined, undefined, XYLO_BARS.length * 2]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={WOOD} roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={pads} args={[undefined, undefined, XYLO_BARS.length * 2]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#7a2f3a" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={posts} args={[post, undefined, 4]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.52} />
      </instancedMesh>
      <instancedMesh ref={knobs} args={[undefined, undefined, 4]}>
        <sphereGeometry args={[0.1, 12, 8]} />
        <meshStandardMaterial color={GOLD} metalness={0.45} roughness={0.3} />
      </instancedMesh>
      <mesh geometry={rope}>
        <meshStandardMaterial color="#d8c39a" roughness={0.9} />
      </mesh>
    </group>
  );
}
