"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { weatherAt, worldNow } from "../../world-clock";
import { createRain } from "./rain";
import { quality } from "../quality";

/** One reusable buffer for slanting rain or low, intermittent gusts. */
export function WorldWeather({ position }: { position: THREE.Vector3 }) {
  const lines = useRef<THREE.LineSegments>(null);
  const material = useRef<THREE.LineBasicMaterial>(null);
  const reduced = useRef(false);
  const count = quality.tier === "high" ? 540 : 280;
  const vertices = useMemo(() => new Float32Array(count * 6), [count]);
  const colors = useMemo(() => new Float32Array(count * 8).fill(1), [count]);
  const updateRain = useMemo(() => createRain(count), [count]);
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
    const color = layer.geometry.getAttribute("color");
    const time = (now % 900_000) / 1000;
    const n = rain ? count : Math.floor(count / 9);
    layer.position.copy(position);
    if (rain) {
      material.current.opacity = 1;
      updateRain(time, position, attribute.array as Float32Array, color.array as Float32Array);
      color.needsUpdate = true;
    } else {
      material.current.opacity = .13 + .09 * Math.sin(time * 2);
      for (let i = 0; i < n; i++) {
        const x = (i * 13.71 + time * 6) % 26 - 13;
        const z = (i * 7.31) % 24 - 12;
        const y = .4 + (i * 3.17) % 3 + .17 * Math.sin(i + time);
        attribute.setXYZ(i * 2, x, y, z);
        attribute.setXYZ(i * 2 + 1, x + .92, y + .025, z);
        color.setW(i * 2, 1);
        color.setW(i * 2 + 1, 1);
      }
      color.needsUpdate = true;
    }
    layer.geometry.setDrawRange(0, n * 2);
    attribute.needsUpdate = true;
  });

  return (
    <lineSegments ref={lines} name="island-weather" frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[vertices, 3]} usage={THREE.DynamicDrawUsage} />
        <bufferAttribute attach="attributes-color" args={[colors, 4]} usage={THREE.DynamicDrawUsage} />
      </bufferGeometry>
      <lineBasicMaterial ref={material} vertexColors color="#bfdeff" transparent depthWrite={false} />
    </lineSegments>
  );
}
