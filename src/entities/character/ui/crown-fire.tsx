"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWardrobeSculpt } from "./blender-wardrobe";

const COUNT = 5;
const fallback = new THREE.ConeGeometry(.055, .21, 8).translate(0, .105, 0);
const amber = new THREE.MeshBasicMaterial({ color: "#ffab38", toneMapped: false });
const heat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const spark = new THREE.OctahedronGeometry(.013);
const ember = new THREE.MeshBasicMaterial({ color: "#ffcf5c", toneMapped: false });
const rim = new THREE.TorusGeometry(.261, .012, 6, 40);
const gold = new THREE.MeshStandardMaterial({ color: "#ffc458", emissive: "#c5470d", metalness: .65, roughness: .3 });

/** Five swept tongues share the Blender sculpt. Two embers peel off behind each flame. */
export function CrownFire() {
  const geometry = useWardrobeSculpt("crown-fire")?.[0].geometry;
  const flames = useRef<THREE.InstancedMesh>(null);
  const sparks = useRef<THREE.InstancedMesh>(null);
  const pose = useMemo(() => new THREE.Object3D(), []);
  const reduced = useRef(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reduced.current = media.matches; };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useFrame(({ clock }) => {
    if (!flames.current || !sparks.current) return;
    const t = reduced.current ? 0 : clock.elapsedTime;
    sparks.current.visible = !reduced.current;
    for (let i = 0; i < COUNT; i++) {
      const phase = i * Math.PI * 2 / COUNT;
      const angle = t * 1.62 + phase;
      const pulse = Math.sin(t * 6.5 + 2 * phase) + .4 * Math.sin(t * 10 + phase);
      const y = .121 + .024 * Math.sin(t * 2.8 + phase);
      pose.position.set(.30 * Math.sin(angle), y, .30 * Math.cos(angle));
      pose.rotation.set(.12, angle, .08 + .045 * pulse, "YXZ");
      pose.scale.set(1 - .05 * pulse, .96 + .16 * pulse, 1);
      pose.updateMatrix();
      flames.current.setMatrixAt(i, pose.matrix);
      if (reduced.current) continue;
      for (let j = 0; j < 2; j++) {
        const age = (t * 1.28 + i * .37 + j * .5) % 1;
        const trail = angle - .18 - age * .53;
        const radius = .31 + .055 * age;
        pose.position.set(radius * Math.sin(trail), y + .10 + age * .24, radius * Math.cos(trail));
        pose.scale.setScalar(Math.sin(age * Math.PI));
        pose.updateMatrix();
        sparks.current.setMatrixAt(i * 2 + j, pose.matrix);
      }
    }
    flames.current.instanceMatrix.needsUpdate = true;
    if (sparks.current.visible) sparks.current.instanceMatrix.needsUpdate = true;
  });
  return <>
    {[-.082, .086].map(y => <mesh key={y} geometry={rim} material={gold} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} />)}
    <instancedMesh ref={flames} name="crown-flames" args={[geometry ?? fallback, geometry ? heat : amber, COUNT]} frustumCulled={false} />
    <instancedMesh ref={sparks} name="crown-embers" args={[spark, ember, COUNT * 2]} frustumCulled={false} />
  </>;
}
