"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { WHITE_L } from "../engine/layout";
import { decorFor } from "../engine/decor";
import { mergeParts, paint, useBuilt } from "./island/shared";

/** Cloth and illuminated metal lie just above the existing floor, with no
 * raised edges to catch a walker. All strips are merged by material. */
export function LoungeDressing() {
  const rug = useBuilt(() => {
    const layers = [
      { w: 14.0, d: 4.3, r: 0.35, y: 0.008, color: "#492533" },
      { w: 13.7, d: 4.02, r: 0.30, y: 0.011, color: "#a17048" },
      { w: 13.45, d: 3.76, r: 0.27, y: 0.014, color: "#522b3a" },
      { w: 12.93, d: 3.26, r: 0.22, y: 0.017, color: "#623844" },
    ];
    const pieces = layers.map(({ w, d, r, y, color }) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2 + r, -d / 2);
      s.lineTo(w / 2 - r, -d / 2);
      s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
      s.lineTo(w / 2, d / 2 - r);
      s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
      s.lineTo(-w / 2 + r, d / 2);
      s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
      s.lineTo(-w / 2, -d / 2 + r);
      s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
      return paint(new THREE.ShapeGeometry(s, 4).rotateX(-Math.PI / 2).translate(0, y, 5.05), color);
    });
    for (const x of [-5.2, -3.5, -1.75, 0, 1.75, 3.5, 5.2]) {
      pieces.push(paint(new THREE.PlaneGeometry(0.34, 0.34).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2)
        .translate(x, 0.02, 6.28), "#a97a50"));
    }
    return mergeParts(pieces);
  });
  return (
    <>
      <mesh geometry={rug} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.98} />
      </mesh>
      <LoungeLightPools />
    </>
  );
}

const LOUNGE_LIGHTS = decorFor("lounge");
function LoungeLightPools() {
  const instances = useRef<THREE.InstancedMesh>(null);
  const floorGlow = useBuilt(() => new THREE.CircleGeometry(1.15, 24).rotateX(-Math.PI / 2));
  const lampShadeGlow = useBuilt(() => new THREE.SphereGeometry(0.11, 9, 6));
  const bulbs = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    LOUNGE_LIGHTS.forEach(({ x, z }, i) => {
      instances.current?.setMatrixAt(i, matrix.makeTranslation(x, 0.025, z + 0.18));
      bulbs.current?.setMatrixAt(i, matrix.makeTranslation(x, 2.78, z));
    });
    for (const mesh of [instances.current, bulbs.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);
  return <>
    <instancedMesh args={[floorGlow, undefined, LOUNGE_LIGHTS.length]} ref={instances}>
      <shaderMaterial transparent depthWrite={false}
        vertexShader={`varying vec2 spot; void main() { spot=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }`}
        fragmentShader={`varying vec2 spot; void main() { float glow=pow(max(0.0, 1.0-length(spot-.5)*2.0),1.55); gl_FragColor=vec4(1.0,.59,.23,glow*.27); }`}
      />
    </instancedMesh>
    <instancedMesh args={[lampShadeGlow, undefined, LOUNGE_LIGHTS.length]} ref={bulbs}>
      <meshBasicMaterial color="#ffdeb3" toneMapped={false} />
    </instancedMesh>
    <pointLight position={[-2, 2.72, -4.31]} color="#f4a877" intensity={23} distance={11} decay={2} />
  </>;
}

/** Inlaid stage markers run out from both edges of the synth. Subdued
 * between the lamps, bright only on the little brass contacts. */
export function NeonStage() {
  const trim = useBuilt(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      for (const z of [WHITE_L / 2 + 0.85, WHITE_L / 2 + 2.15, WHITE_L / 2 + 4.05]) {
        const tint = side > 0 ? "#3faac0" : "#9c4b92";
        const y = 0.016;
        const span = 8;
        const x = side * (span / 2 + 2.6);
        parts.push(paint(new THREE.PlaneGeometry(span, 0.025).rotateX(-Math.PI / 2).translate(x, y, z), tint));
        for (let k = 0; k < 7; k++) {
          parts.push(paint(new THREE.PlaneGeometry(0.24, 0.047).rotateX(-Math.PI / 2)
            .translate(side * (3.02 + k * span / 7), y + 0.002, z), tint));
        }
      }
    }
    return mergeParts(parts);
  });
  return <mesh geometry={trim}><meshBasicMaterial vertexColors transparent opacity={0.5} depthWrite={false} /></mesh>;
}
