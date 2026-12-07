"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater, nearXylophoneWater } from "../../engine/hall-shore";
import { SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { shadowsNear, type FishShadow } from "../../fishing-water";

export function FishingShadows({ position, stream, fishing }: {
  position: THREE.Vector3;
  stream?: boolean;
  fishing?: RefObject<FishingMotion>;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const cache = useRef<{ x: number; z: number; stream: boolean; shadows: FishShadow[] }>({
    x: Infinity, z: Infinity, stream: false, shadows: [],
  });
  const pose = useRef(new THREE.Object3D());
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, .42);
    shape.bezierCurveTo(.19, .33, .18, .06, .055, -.19);
    shape.lineTo(.15, -.37);
    shape.lineTo(0, -.29);
    shape.lineTo(-.15, -.37);
    shape.lineTo(-.055, -.19);
    shape.bezierCurveTo(-.18, .06, -.19, .33, 0, .42);
    return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const layer = mesh.current;
    if (!layer) return;
    const creek = stream ?? nearXylophoneWater(position.x, position.y, position.z);
    if (!creek && seaDistance(position.x, position.z) < -12) {
      layer.count = 0;
      return;
    }
    if (cache.current.stream !== creek || Math.hypot(position.x - cache.current.x, position.z - cache.current.z) > 1.5) {
      cache.current = {
        x: position.x, z: position.z, stream: creek,
        shadows: shadowsNear(position, 12, point => isFishingWater(creek, point)),
      };
    }
    const { shadows } = cache.current;
    const transform = pose.current;
    const now = Date.now(), state = fishing?.current;
    const { castAt, reelAt, target, lure, reduced, endAt, biteAt } = state ?? { castAt: 0, reelAt: 0, endAt: 0, biteAt: 0, reduced: true };
    const y = (creek ? STREAM_LEVEL : SEA.level) + .032;
    const approaching = Boolean(lure && target && castAt && now <= endAt + 600 && !reelAt);
    let count = 0;
    for (const school of shadows) {
      if (approaching && lure && school.x === lure.x && school.z === lure.z) continue;
      const wave = reduced ? 0 : Math.sin(now * .0018 + school.x + school.z) * .24;
      const heading = school.facing + (reduced ? 0 : .17 * Math.sin(now * .0016 + school.z));
      transform.position.set(school.x + Math.sin(heading) * wave, y, school.z + Math.cos(heading) * wave);
      transform.rotation.set(0, heading, 0);
      transform.scale.setScalar(school.size);
      transform.updateMatrix();
      layer.setMatrixAt(count++, transform.matrix);
    }
    if (approaching && target && lure) {
      const baited = lure.x === target.x && lure.z === target.z;
      const approach = THREE.MathUtils.smoothstep(now, castAt + 900, Math.max(castAt + 1500, biteAt - 1100));
      const dx = target.x - lure.x, dz = target.z - lure.z;
      transform.position.set(THREE.MathUtils.lerp(lure.x, target.x - dx * .12, approach), y,
        THREE.MathUtils.lerp(lure.z, target.z - dz * .12, approach) - (baited && !reduced ? .25 * (1 - approach) : 0));
      transform.rotation.set(0, Math.atan2(dx, dz), 0);
      transform.scale.setScalar(baited ? approach : 1.05);
      transform.updateMatrix();
      layer.setMatrixAt(count++, transform.matrix);
    }
    layer.count = count;
    layer.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh
    name="fish-shadows"
    ref={mesh}
    args={[geometry, undefined, 64]}
    frustumCulled={false}
    renderOrder={4}
  >
    <meshBasicMaterial color="#163643" opacity={.74} transparent depthWrite={false} side={THREE.DoubleSide} />
  </instancedMesh>;
}
