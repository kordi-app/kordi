"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWardrobeSculpt } from "./blender-wardrobe";
import { bands, shell, TailorPattern } from "./tailor-pattern";
import { makeTailorGarment, type TailorGarmentId } from "./tailor-garment-patterns";

const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
const oiledCotton = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, side: THREE.DoubleSide });
const metal = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.38,
  side: THREE.DoubleSide,
});
const silk = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.48,
  metalness: 0.08,
  side: THREE.DoubleSide,
});
const luminousThread = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const time = { value: 0 };
const auroraSilk = silk.clone();
auroraSilk.onBeforeCompile = (shader) => {
  shader.uniforms.auroraTime = time;
  shader.vertexShader =
    "varying vec3 coatPoint;\n" +
    shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ncoatPoint = position;");
  shader.fragmentShader =
    "varying vec3 coatPoint; uniform float auroraTime;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
     float band = 0.5+0.5*cos(atan(coatPoint.x, coatPoint.z)*3.0+coatPoint.y*8.0+auroraTime);
     diffuseColor.rgb += vec3(0.011,0.050,0.045)*band*band;`,
    );
};

const collection = new Map<TailorGarmentId, ReturnType<typeof makeTailorGarment>>();

/** Only the rare silk carries a drifting sheen. Reduced motion keeps the same colour at rest. */
function AuroraSheen() {
  const moving = useRef(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => {
      moving.current = !media.matches;
    };
    preference();
    media.addEventListener("change", preference);
    return () => media.removeEventListener("change", preference);
  }, []);
  useFrame(({ clock }) => {
    time.value = moving.current ? clock.elapsedTime * 0.31 : 0;
  });
  return null;
}

/** Follows the torso from Kordi's broad lower body up to the collar below its cheeks. */
export function TailorGarment({ id }: { id: TailorGarmentId }) {
  const sculpt = useWardrobeSculpt(id);
  const fabric =
    id === "rain-slicker" ? oiledCotton : id === "aurora-mantle" ? auroraSilk : id === "lantern-kimono" ? silk : cloth;
  if (sculpt?.some((part) => part.name === "Cloth")) {
    return (
      <group dispose={null}>
        {sculpt.filter(({ name }) => name !== "Sleeve").map(({ name, geometry, material }, i) =>
          <mesh key={`${name}/${i}`} castShadow geometry={geometry} material={name === "Cloth" ? fabric : material} />,
        )}
        {id === "aurora-mantle" ? <AuroraSheen /> : null}
      </group>
    );
  }
  let garment = collection.get(id);
  if (!garment) {
    garment = makeTailorGarment(id);
    collection.set(id, garment);
  }
  return (
    <group dispose={null}>
      <mesh castShadow geometry={garment.cloth} material={fabric} />
      {garment.metal ? <mesh geometry={garment.metal} material={metal} /> : null}
      {garment.light ? <mesh geometry={garment.light} material={luminousThread} /> : null}
      {id === "aurora-mantle" ? <AuroraSheen /> : null}
    </group>
  );
}

const sleeves = {
  "tide-sailor": ["#23445f", "#e8e6d1", 0.13, 0.122],
  "apricot-frock": ["#efa485", "#fce0b7", 0.085, 0.121],
  "kelp-haori": ["#315451", "#95af96", 0.19, 0.167],
  "rain-slicker": ["#e3ad31", "#c19434", 0.21, 0.139],
  "velvet-maestro": ["#703149", "#e3bd71", 0.19, 0.128],
  "lantern-kimono": ["#604968", "#c2928d", 0.215, 0.181],
} as const;
const sleeveMeshes = new Map<string, THREE.BufferGeometry>();

/** The cuff's local pivot is the same as the arm. */
export function makeSleeveGeometry(id: TailorGarmentId) {
  if (id === "cloud-cape" || id === "aurora-mantle") return null;
  let geometry = sleeveMeshes.get(id);
  if (!geometry) {
    const [fabric, trim, length, cuff] = sleeves[id];
    const p = new TailorPattern();
    const profile = bands(cuff, cuff + 0.004, id === "apricot-frock" ? 0.124 : 0.112, 0.095, 0.067);
    const coat = shell(
      (a) => -length - (id === "lantern-kimono" || id === "kelp-haori" ? 0.036 * (1 - Math.cos(a)) * 0.5 : 0),
      () => 0.035,
      (_a, t) => profile(t),
      0.98,
    );
    p.garment(coat, fabric, 32, 6);
    p.band(coat, 0.04, 0.14, trim, 0.002);
    if (id === "tide-sailor" || id === "velvet-maestro") p.band(coat, 0.2, 0.235, trim, 0.002);
    p.rim(coat, 0.008, 0.004, trim, 0.001);
    geometry = p.finish().cloth;
    sleeveMeshes.set(id, geometry);
  }
  return geometry;
}

export function TailorSleeve({ id }: { id: TailorGarmentId }) {
  const sculpt = useWardrobeSculpt(id);
  const geometry = sculpt?.find(({ name }) => name === "Sleeve")?.geometry ?? makeSleeveGeometry(id);
  return geometry ? <mesh castShadow geometry={geometry} material={id === "rain-slicker" ? oiledCotton : cloth} dispose={null} /> : null;
}
