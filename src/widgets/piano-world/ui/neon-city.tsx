"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { NEON_QUAY, NEON_SHOPS, type NeonShop } from "../engine/neon-city";
import { useBuilt } from "./island/shared";
import { shopGeometry, skylineGeometry, streetGeometry, trainGeometry } from "./neon-city-geometry";
import { makeSceneMeshesHook } from "./scene-mesh-kit";

const useArchitecture = makeSceneMeshesHook("neon-architecture.glb", [
  "motelShell", "motelLight", "noodlesShell", "noodlesLight", "recordsShell", "recordsLight",
  "workshopShell", "workshopLight", "pylonShell", "pylonLight",
] as const);
type Architecture = NonNullable<ReturnType<typeof useArchitecture>>;

// The arms point along the pedestrian route. Each finish shares one instanced draw.
const PYLONS = [
  [-29, 1.7, 1.3], [-17.1, -2, 0.8], [-4.9, -10.3, 0.4], [6.9, -12.9, -0.5],
  [20.2, -16, -0.9], [19.9, -4.1, -1.4], [15, 13.25, 1.5], [-22, -18.3, 1.4],
  [-17.6, -23.5, 0.8], [32.8, 17.5, -1.4],
] as const;

function StreetLights({ kit }: { kit: Architecture }) {
  const posts = useRef<THREE.InstancedMesh>(null);
  const lights = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const placement = new THREE.Object3D();
    for (const mesh of [posts.current, lights.current]) {
      if (!mesh) continue;
      PYLONS.forEach(([x, z, yaw], i) => {
        placement.position.set(x, 0, z);
        placement.rotation.y = yaw;
        placement.updateMatrix();
        mesh.setMatrixAt(i, placement.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [kit]);
  return (
    <>
      <instancedMesh ref={posts} args={[kit.pylonShell, undefined, PYLONS.length]}>
        <meshStandardMaterial vertexColors roughness={0.55} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={lights} args={[kit.pylonLight, undefined, PYLONS.length]}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function pavement() {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 1080;
  const g = canvas.getContext("2d")!;
  const sx = canvas.width / 72,
    sz = canvas.height / 50;
  g.scale(sx, sz);
  g.translate(36, 29);
  const rect = (x: number, z: number, w: number, d: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, z, w, d);
  };
  rect(-36, -29, 72, 50, "#35485a");
  g.lineWidth = 0.026;
  g.strokeStyle = "#435769";
  for (let x = -36; x < 36; x += 1.38) {
    g.beginPath();
    g.moveTo(x, -29);
    g.lineTo(x, 21);
    g.stroke();
  }
  for (let z = -29; z < 21; z += 1.38) {
    g.beginPath();
    g.moveTo(-36, z);
    g.lineTo(36, z);
    g.stroke();
  }
  // Service street behind the piano, cross streets and a pedestrian crossing on the quay.
  rect(-36, -9.05, 58, 4.5, "#263346");
  rect(-18.55, -29, 3.52, 50, "#29384a");
  rect(7.43, -29, 3.28, 50, "#29384a");
  rect(-36, 8.0, 56, 3.75, "#29384a");
  for (let x = -34; x < 21; x += 3.05) {
    if ((x > -19 && x < -14) || (x > 6 && x < 11)) continue;
    rect(x, -6.93, 1.28, 0.065, "#b4a389");
    rect(x, 9.84, 1.23, 0.065, "#a5978a");
  }
  for (let i = 0; i < 7; i++) {
    rect(6.8, -8.85 + i * 0.6, 1.25, 0.28, "#a6a8aa");
    rect(-19.8, 8.04 + i * 0.55, 1.25, 0.25, "#a6a8aa");
  }
  for (let z = -25; z < 20; z += 2.15) {
    rect(-18.55, z, 0.085, 0.98, "#9b8a83");
    rect(10.65, z, 0.085, 0.98, "#a09590");
  }
  for (const [x, z] of [
    [-20.1, -4.45],
    [13.2, -9.33],
    [-9.4, 7.72],
    [18.8, 10.82],
    [-18.78, 1.6],
  ]) {
    rect(x, z, 1.06, 0.33, "#797b86");
    rect(x + 0.035, z + 0.035, 0.99, 0.26, "#303445");
    for (let i = 0; i < 10; i++) rect(x + 0.08 + i * 0.091, z + 0.03, 0.031, 0.28, "#737782");
  }
  // The original three-octave dance pad remains the central pedestrian square.
  rect(-12.6, -3.5, 25.2, 7.82, "#28394b");
  for (let x = -12.6; x <= 12.6; x += 1.08) rect(x, -3.5, 0.021, 7.82, "#415369");
  for (let z = -3.5; z < 4.4; z += 1.08) rect(-12.6, z, 25.2, 0.025, "#415369");
  rect(-12.6, 4.28, 25.2, 0.1, "#737184");
  rect(NEON_QUAY.x, 5.48, 36 - NEON_QUAY.x, 15.5, "#49596a");
  for (let x = 21.45; x < 36; x += 0.31) {
    rect(x, 5.48, 0.025, 15.5, "#494957");
  }
  for (let z = 5.9; z < 21; z += 2.9)
    for (let x = 21.58; x < 36; x += 0.62) {
      rect(x, z, 0.045, 0.042, "#3b4051");
    }
  const light = (x: number, z: number, w: number, d: number, rgb: string, opacity: number) => {
    g.save();
    g.translate(x, z);
    g.scale(w, d);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, `rgba(${rgb},${opacity})`);
    grad.addColorStop(0.45, `rgba(${rgb},${opacity * 0.45})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  for (const [x, z, w, d, rgb] of [
    [-22, -1.2, 5.1, 3.2, "250,125,94"],
    [15, -10.9, 5.3, 4.3, "231,90,167"],
    [0.5, -10.3, 6, 4.4, "72,210,225"],
    [-2.3, -9.8, 1.3, 5.2, "105,234,247"],
    [-29.4, -5.8, 3.3, 2.6, "120,203,217"],
    [20.9, 4.6, 2.5, 7.2, "105,195,211"],
    [-7, 2.8, 6.2, 2.1, "142,86,171"],
  ] as const)
    light(x, z, w, d, rgb, 0.49);
  for (const [x, z, yaw] of PYLONS) {
    light(x + Math.sin(yaw), z + Math.cos(yaw), 2.25, 2.1, "106,192,215", 0.36);
  }
  let seed = 613;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 24000; i++) {
    const x = random() * 72 - 36,
      z = random() * 50 - 29;
    rect(x, z, 0.025 + random() * 0.11, 0.013 + random() * 0.026, i % 2 ? "#b9c2d017" : "#0d132c24");
  }
  for (const { x, z, w, d } of NEON_SHOPS) light(x, z + d / 2 + 0.08, w * 0.58, 0.65, "16,17,33", 0.5);
  // Broken reflections turn the light pools into wet pavement without a reflection render pass.
  for (const [x, z, c] of [
    [-22, -1.1, "#ffd3ab"],
    [15, -11.5, "#ff95c7"],
    [-2.3, -10.3, "#99f4ff"],
    [-29.6, -6.2, "#a5edf0"],
  ] as const) {
    for (let i = 0; i < 140; i++) {
      const dz = random() * 4.3,
        dx = (random() - 0.5) * (1 + dz * 0.68);
      rect(x + dx, z + dz, 0.06 + random() * 0.45, 0.016 + random() * 0.034, c + (i % 3 ? "33" : "57"));
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function shopSign(kind: NeonShop["kind"]) {
  const canvas = document.createElement("canvas");
  canvas.width = kind === "motel" ? 144 : 640;
  canvas.height = kind === "motel" ? 448 : 144;
  const g = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  g.fillStyle = kind === "noodles" ? "#4b2538" : kind === "motel" ? "#192f44" : "#28354a";
  g.fillRect(0, 0, w, h);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const letters = (label: string, x: number, y: number, size: number, c: string, italic = false) => {
    g.font = `${italic ? "italic " : ""}bold ${size}px "Arial Narrow", Helvetica, sans-serif`;
    g.fillStyle = c;
    g.shadowColor = c;
    g.shadowBlur = 7;
    g.fillText(label, x, y);
    g.shadowBlur = 0;
  };
  if (kind === "motel") {
    for (let i = 0; i < 5; i++) letters("MOTEL"[i], w / 2, 47 + i * 86, 82, "#bbfaff");
    g.fillStyle = "#52d7ed";
    g.fillRect(5, 8, 4, h - 16);
    g.fillRect(w - 9, 8, 4, h - 16);
  } else {
    const text = kind === "noodles" ? "NORI NOODLES" : kind === "records" ? "SIDE B" : "TRANSMISSION";
    const accent = kind === "noodles" ? "#ffa36e" : kind === "records" ? "#a0ffff" : "#a3bbf4";
    g.strokeStyle = accent;
    g.lineWidth = 4;
    if (kind === "noodles") {
      // Bowl, chopsticks and steam in the takeaway's window colours.
      const x = 80;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, 68, 39, 0, Math.PI);
      g.stroke();
      g.beginPath();
      g.ellipse(x, 69, 39, 8, 0, 0, Math.PI * 2);
      g.stroke();
      for (let j = 0; j < 2; j++) {
        g.beginPath();
        g.moveTo(x + 3 + j * 9, 62);
        g.lineTo(x + 37 + j * 10, 28);
        g.stroke();
      }
      g.fillStyle = "#ffce94";
      g.fillRect(13, 13, 4, h - 26);
      g.fillRect(w - 16, 13, 4, h - 26);
    } else {
      for (const y of [12, h - 12]) {
        g.fillStyle = accent;
        g.fillRect(10, y, w * 0.2, 3);
        g.fillRect(w * 0.78, y, w * 0.2, 3);
      }
    }
    letters(
      text,
      kind === "noodles" ? w * 0.6 : w / 2,
      kind === "records" ? h * 0.42 : h * 0.52,
      kind === "records" ? 79 : kind === "noodles" ? 57 : 63,
      accent,
      kind === "records",
    );
    if (kind === "records") letters("R E C O R D S", w / 2, h * 0.79, 29, "#ffa6c9");
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Backlit interiors sit behind the outer mullions. Hand-drawn shop stock stays legible through the glass. */
function showroomTexture(shop: NeonShop) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 192;
  const g = canvas.getContext("2d")!;
  const w = canvas.width,
    h = canvas.height;
  const { kind } = shop;
  const fill = (x: number, y: number, width: number, height: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, width, height);
  };
  const disc = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const interior = g.createLinearGradient(0, 0, 0, h);
  const palette =
    kind === "noodles"
      ? ["#d9a075", "#94685d", "#4c3d50"]
      : kind === "records"
        ? ["#bda2a9", "#706984", "#423f60"]
        : ["#9fc4ba", "#68898d", "#424f66"];
  interior.addColorStop(0, palette[0]);
  interior.addColorStop(0.6, palette[1]);
  interior.addColorStop(1, palette[2]);
  g.fillStyle = interior;
  g.fillRect(0, 0, w, h);
  if (kind === "records") {
    const covers = ["#c78886", "#598d96", "#ddb77e", "#b4778b", "#8fa8a4", "#737893"];
    for (let i = 0; i < 11; i++) {
      const x = 12 + i * 69,
        y = 54 + (i % 3) * 6;
      fill(x, y, 55, 57, "#35384b");
      fill(x + 3, y + 2, 50, 51, covers[i % 6]);
      if (i % 2 === 0) {
        disc(x + 27, y + 26, 17, "#35364c");
        disc(x + 27, y + 26, 5, covers[(i + 2) % 6]);
      } else {
        for (let j = 0; j < 4; j++) fill(x + 6, y + 18 + j * 6, 38 - j * 5, 3, "#e2c7af");
      }
      fill(x + 5, y + 5, 25, 2, "#ebd7bd");
      fill(x + 3, 129, 51, 4, "#646072");
    }
    fill(0, 135, w, 7, "#282f47");
    fill(0, 142, w, 3, "#efa0bb");
    for (let i = 0; i < 43; i++) fill(i * 18.3, 157 - (i % 4) * 2, 13, 36, covers[i % 6]);
  } else if (kind === "noodles") {
    fill(0, 91, w, 4, "#5e494d");
    fill(0, 151, w, 8, "#543f47");
    for (let i = 0; i < 18; i++) {
      const x = 8 + i * 43,
        y = 71 - (i % 4) * 4;
      fill(x, y, 12, 90 - y, ["#463946", "#ac5b4a", "#716454", "#c6a67f"][i % 4]);
      fill(x + 2, y + 8, 8, 7, "#d9b089");
    }
    for (let i = 0; i < 5; i++) {
      const x = 80 + i * 150;
      g.fillStyle = "#e0c7ae";
      g.beginPath();
      g.ellipse(x, 134, 20, 13, 0, 0, Math.PI);
      g.fill();
      g.strokeStyle = "#786466";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + 4, 134);
      g.lineTo(x + 22, 108);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      fill(33 + i * 184, 12, 36, 44, "#e1bf9d");
      for (let j = 0; j < 4; j++) fill(39 + i * 184, 19 + j * 7, 20 - j * 2, 2, "#80645f");
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const x = 36 + i * 185;
      fill(x, 22, 67, 53, "#5b686f");
      fill(x + 4, 26, 59, 45, "#a9b4b0");
      disc(x + 22, 42, 9, "#ddb794");
      fill(x + 4, 57, 59, 14, "#7b9696");
      fill(x + 91, 84, 4, 47, "#555c65");
      g.fillStyle = "#dec6a5";
      g.beginPath();
      g.moveTo(x + 74, 87);
      g.lineTo(x + 83, 62);
      g.lineTo(x + 101, 62);
      g.lineTo(x + 111, 87);
      g.fill();
    }
    fill(0, 130, w, 8, "#bf9a86");
    fill(0, 138, w, 54, "#73616b");
    for (let x = 0; x < w; x += 13) fill(x, 138, 3, 54, "#5d5664");
  }
  // Reflected light catches the upper panes at street level.
  for (let i = 0; i < 9; i++) {
    g.fillStyle = "#d5f2f316";
    g.beginPath();
    g.moveTo(i * 100, 0);
    g.lineTo(i * 100 + 22, 0);
    g.lineTo(i * 100 - 40, h);
    g.lineTo(i * 100 - 62, h);
    g.fill();
  }
  const bays = Math.round(shop.w / 1.4);
  for (let i = 0; i <= bays; i++) {
    fill((i * w) / bays - 5, 0, 10, h, "#30354a");
    fill((i * w) / bays + 4, 0, 2, h, "#a3a0a1");
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function Baked({ parts }: { parts: Pick<ReturnType<typeof shopGeometry>, "shell" | "lit"> }) {
  return (
    <>
      <mesh geometry={parts.shell}>
        <meshStandardMaterial vertexColors roughness={0.79} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.lit}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </>
  );
}

function ShopFallback({ shop }: { shop: NeonShop }) {
  const parts = useBuilt(() => shopGeometry(shop));
  return <Baked parts={parts} />;
}

function Shop({ shop, player, kit }: { shop: NeonShop; player: THREE.Vector3; kit: Architecture | null }) {
  const sign = useBuilt(() => shopSign(shop.kind));
  const glass = useBuilt(() => showroomTexture(shop));
  const group = useRef<THREE.Group>(null);
  const { x, z, w, h, d, kind } = shop;
  useFrame(({ camera }) => {
    if (!group.current) return;
    const front = z + d / 2;
    const t = (front - player.z) / (camera.position.z - player.z);
    // Cut the facade away only when it passes directly between the camera and the player's head.
    const cx = player.x + (camera.position.x - player.x) * t;
    group.current.visible = !(
      t > 0 &&
      t < 1 &&
      Math.abs(cx - x) < w / 2 + 0.35 &&
      player.y + 1.4 + (camera.position.y - player.y - 1.4) * t < h + 0.5
    );
  });
  const vertical = kind === "motel";
  const signW = vertical ? 1.13 : kind === "records" ? 4.85 : w * 0.85,
    signH = vertical ? 4.1 : 1.0;
  return (
    <group ref={group} position={[x, 0, z]}>
      {kit ? <Baked parts={{ shell: kit[`${kind}Shell`], lit: kit[`${kind}Light`] }} /> : <ShopFallback shop={shop} />}
      <mesh position={[0, 1.27, d / 2 + 0.119]}>
        <planeGeometry args={[w - 0.65, 1.58]} />
        <meshBasicMaterial map={glass} toneMapped={false} />
      </mesh>
      <mesh
        position={[
          vertical ? -3.14 : kind === "records" ? 1.65 : 0,
          vertical ? 3.34 : kind === "records" ? 3.62 : kind === "noodles" ? 3.19 : 2.51,
          d / 2 + (vertical ? 0.57 : kind === "workshop" ? 0.25 : 0.21),
        ]}
      >
        <planeGeometry args={[signW, signH]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  );
}

const waterVertex = `
varying vec3 world;
#include <fog_pars_vertex>
void main(){world=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(world,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const waterFragment = `
uniform float time;
varying vec3 world;
#include <fog_pars_fragment>
void main(){
  vec2 p=world.xz; float ripple=sin(p.y*6.4+sin(p.x*2.1+p.y*.8+time*.6)*1.8+sin(p.x*4.-p.y*.65)*.52+time*.85);
  float broad=sin(p.y*1.9+p.x*.43+sin(p.x*.91+time*.23));
  vec3 color=mix(vec3(.004,.014,.031),vec3(.012,.045,.078),.5+.5*broad);
  float broken=smoothstep(.46,.95,ripple)*smoothstep(-.4,.77,broad)*(.55+.45*sin(p.x*1.4-p.y*.5+time*.25));
  float pink=exp(-abs(p.x-32.8+sin(p.y*.7)*1.2)*.57);
  float teal=exp(-abs(p.x-24.5+sin(p.y*.5)*.55)*.63);
  color+=broken*(pink*vec3(.37,.045,.16)+teal*vec3(.045,.28,.34)+vec3(.012,.027,.04));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const skyVertex = `varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFragment = `varying vec3 dir;
void main(){
  vec3 d=normalize(dir);
  float cityGlow=pow(max(0.,dot(d,normalize(vec3(.58,.02,-1.)))),5.);
  vec3 horizon=mix(vec3(.06,.11,.19), vec3(.09,.18,.26),cityGlow);
  vec3 night=mix(horizon,vec3(.012,.026,.073),smoothstep(-.04,.5,d.y));
  gl_FragColor=vec4(night,1.);
}`;

export function NeonCity({ player }: { player: THREE.Vector3 }) {
  const kit = useArchitecture();
  const floor = useBuilt(pavement),
    skyline = useBuilt(skylineGeometry),
    streets = useBuilt(streetGeometry),
    train = useBuilt(trainGeometry);
  const trainGroup = useRef<THREE.Group>(null),
    outerSky = useRef<THREE.Mesh>(null);
  const waterMaterial = useRef<THREE.ShaderMaterial>(null);
  const water = useMemo(() => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]), []);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    if (waterMaterial.current) waterMaterial.current.uniforms.time.value = t;
    if (outerSky.current) outerSky.current.position.copy(camera.position);
    if (trainGroup.current) trainGroup.current.position.x = ((t * 3.45 + 45) % 104) - 52;
  });
  return (
    <group name="Neon waterfront">
      <mesh ref={outerSky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[106, 32, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.018, -4]} receiveShadow>
        <planeGeometry args={[72, 50]} />
        <meshStandardMaterial map={floor} roughness={0.49} metalness={0.12} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(NEON_QUAY.x + 100) / 2, 0.002, (NEON_QUAY.z - 80) / 2]}>
        <planeGeometry args={[100 - NEON_QUAY.x, NEON_QUAY.z + 80]} />
        <shaderMaterial
          ref={waterMaterial}
          vertexShader={waterVertex}
          fragmentShader={waterFragment}
          uniforms={water}
          fog
        />
      </mesh>
      <Baked parts={skyline} />
      <Baked parts={streets} />
      {kit ? <StreetLights kit={kit} /> : null}
      {NEON_SHOPS.map((shop) => (
        <Shop key={shop.kind} shop={shop} player={player} kit={kit} />
      ))}
      <group ref={trainGroup} position={[0, 4.47, -31.7]}>
        <Baked parts={train} />
      </group>
    </group>
  );
}
