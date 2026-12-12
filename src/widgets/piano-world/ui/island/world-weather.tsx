"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { weatherAt, worldNow } from "../../world-clock";
import { quality } from "../quality";

/** One reusable buffer for slanting rain or low, intermittent gusts. */
export function WorldWeather({ position }: { position: THREE.Vector3 }) {
  const lines = useRef<THREE.LineSegments>(null);
  const material = useRef<THREE.LineBasicMaterial>(null);
  const reduced = useRef(false);
  const count = quality.tier === "high" ? 440 : 180;
  const vertices = useMemo(() => new Float32Array(count * 6), [count]);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reduced.current = query.matches; };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useFrame(() => {
    const layer = lines.current;
    if (!layer || !material.current) return;
    const now = worldNow(), weather = weatherAt(now);
    const rain = weather === "rain";
    layer.visible = !reduced.current && (rain || weather === "wind");
    if (!layer.visible) return;
    const attribute = layer.geometry.getAttribute("position");
    const time = (now % 900_000) / 1000;
    const n = rain ? count : Math.floor(count / 9);
    material.current.opacity = rain ? .46 : .13 + .09 * Math.sin(time * 2);
    layer.position.copy(position);
    for (let i = 0; i < n; i++) {
      const x = (i * 13.71 + time * (rain ? 1.6 : 6)) % 26 - 13;
      const z = (i * 7.31) % 24 - 12;
      const y = rain ? 10 - (i * 3.97 + time * 11) % 11 : .4 + (i * 3.17) % 3 + .17 * Math.sin(i + time);
      attribute.setXYZ(i * 2, x, y, z);
      attribute.setXYZ(i * 2 + 1, x + (rain ? .048 : .92), y + (rain ? -.33 : .025), z);
    }
    layer.geometry.setDrawRange(0, n * 2);
    attribute.needsUpdate = true;
  });

  return (
    <lineSegments ref={lines} name="island-weather" frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[vertices, 3]} usage={THREE.DynamicDrawUsage} />
      </bufferGeometry>
      <lineBasicMaterial ref={material} color="#d4ebff" transparent depthWrite={false} />
    </lineSegments>
  );
}
