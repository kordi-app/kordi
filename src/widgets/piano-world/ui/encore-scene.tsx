"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clockAngle, courseRuntime, goalSpots, type CourseDef, type Platform } from "../engine/course";
import { makeSceneMeshesHook } from "./scene-mesh-kit";

const instruments = ["Piano", "Harp", "Violin", "Drum"] as const;
const useKit = makeSceneMeshesHook("encore.glb", [...instruments, "Jelly", "Whale", "Wheel", "Face", "Pendulum", "Inlay", "Shoal", "Podium"] as const);
const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .42 });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const rim = new THREE.TorusGeometry(1,.018,6,72);
const spectrum = ["#ff797e","#ffb060","#ffed87","#60ffc3","#74dcff","#9d9aff","#f298ff"];
// The last instrument completes the lyre in the sky.
const lyre = new THREE.BufferGeometry().setFromPoints([
  [-2,1],[-1.5,-1],[0,-2],[1.5,-1],[2,1],[1,1.7],[.7,.6],[-.7,.6],[-1,1.7],[-2,1],
].map(([x,y]) => new THREE.Vector3(x,y,0)));
const stars = new THREE.BufferGeometry();
const dust = Array.from({ length: 920 }, (_,i) => [
  Math.sin(i*83.71)*34, (i*.457)%48-2, -7-22*(.5+.5*Math.sin(i*71.8)),
]).flat();
stars.setAttribute("position", new THREE.Float32BufferAttribute(dust,3));

export function stepTint(course: CourseDef, p: Platform, i: number) {
  if (p.kind === "goal") return;
  if (course.id === "symphony") return i>32 ? spectrum[i-33] : p.part !== undefined ? "#ffe09d" : ["#c7daff","#a6ffdf","#ffb5ca","#d4a2ff"][Math.floor(i/8)];
  if (course.id === "lagoon") return p.behavior === "bounce" ? "#ffa8dd" : p.behavior === "lift" ? "#9affed" : i%2 ? "#55d6ed" : "#93a9ff";
  if (course.id === "clockwork") return p.behavior === "crumble" ? "#f47748" : p.behavior === "slide" ? "#7ee7d6" : "#ffce81";
}

export function EncoreScene({ course }: { course: CourseDef }) {
  const kit = useKit();
  const { treasure } = goalSpots(course);
  const constellation = useRef<THREE.Group>(null);
  const pendulum = useRef<THREE.Group>(null);
  const shoal = useRef<THREE.Mesh>(null);
  const sky = useRef<THREE.Points>(null);
  const float = useRef<THREE.Group>(null);
  const whale = useRef<THREE.Mesh>(null);
  const wheels = useRef<THREE.Group>(null);
  const band = useRef<THREE.Group>(null);
  const platforms = course.platforms;
  const sea = course.id === "lagoon";
  const clock = course.id === "clockwork";
  useFrame(() => {
    const t = courseRuntime.time;
    if (pendulum.current) pendulum.current.rotation.z = .48 * Math.sin(t * Math.PI / 2);
    if (shoal.current) {
      shoal.current.position.set(14*Math.sin(t*.26), 6+4*Math.cos(t*.43), -7+1.8*Math.cos(t*.26));
      shoal.current.rotation.y = Math.atan2(.47*Math.sin(t*.26),3.64*Math.cos(t*.26));
    }
    if (constellation.current) {
      constellation.current.visible = courseRuntime.voices === 4;
      constellation.current.position.y = 31 + .3 * Math.sin(t);
    }
    if (sky.current) sky.current.position.y = 1.6*Math.sin(.22*t);
    if (whale.current) {
      whale.current.position.set(16*Math.sin(t*.14), 10+7*Math.sin(.18*t),-12+2*Math.cos(t*.14));
      whale.current.rotation.y = Math.atan2(.28*Math.sin(t*.14),2.24*Math.cos(t*.14));
    }
    float.current?.children.forEach((o,i) => {
      o.position.y = 4+i*8+.42*Math.sin(t*1.7+i);
      o.scale.y = 1.7+.25*Math.cos(t*1.7+i);
      o.rotation.y = t*.2+i;
    });
    wheels.current?.children.forEach((o,i) => {
      o.rotation.z = clockAngle(t)*(i%2 ? -.25 : .25);
    });
    band.current?.children.forEach((o,i) => {
      o.position.y = platforms[(i+1)*8].y + .25 + .1*Math.sin(t*2+i);
      o.rotation.y = .4*Math.sin(t+i);
      o.scale.setScalar(i < courseRuntime.voices ? .94 : .68);
    });
  });
  return <>
    {kit && <>
      <mesh geometry={kit.Inlay} material={enamel} position={[treasure.x,treasure.y,treasure.z]} />
      <mesh geometry={kit.Podium} material={glow} position={[treasure.x,treasure.y+.28,0]} />
    </>}
    <mesh rotation-x={-Math.PI/2} position-y={-.015}>
      <circleGeometry args={[20,72]} />
      <meshStandardMaterial color={sea ? "#124266" : clock ? "#40202e" : "#242050"} />
    </mesh>
    <points ref={sky} geometry={stars}><pointsMaterial size={sea ? .1 : .065} color={sea ? "#7fffff" : clock ? "#ffc368" : "#fffaff"} /></points>
    {sea ? <>
      <mesh position={[0,8,0]} scale={[16,29,16]}>
        <sphereGeometry args={[1,24,16]} />
        <meshBasicMaterial color="#43e8f5" wireframe transparent opacity={.09} depthWrite={false} side={THREE.BackSide} />
      </mesh>
      {kit && <>
        <group ref={float}>{[0,1,2,3].map(i=><mesh key={i} geometry={kit.Jelly} scale={1.68} material={glow} />)}</group>
        <mesh ref={shoal} geometry={kit.Shoal} material={glow} />
        <mesh ref={whale} geometry={kit.Whale} material={enamel} scale={2.15} />
      </>}
    </> : clock ? <>
      {kit && <>
        {[6,16,26].map(y => <mesh key={y} position={[0,y,-9.4]} geometry={kit.Face} rotation-x={Math.PI/2} scale={4} material={glow} />)}
        <group ref={pendulum} position={[0,16,-8.9]}>
          <mesh geometry={kit.Pendulum} scale={5} material={enamel} />
        </group>
      </>}
      <group ref={wheels}>
        {kit && Array.from({length: 9},(_,i)=><mesh key={i} geometry={kit.Wheel} material={enamel}
          position={[(i%3-1)*9,6+Math.floor(i/3)*10,-10]} rotation-order="ZXY" rotation-x={Math.PI/2} scale={4.5} />)}
      </group>
      {[-13,-7,7,13].map(x => <group key={x} position={[x,15,-8]}>
        <mesh><cylinderGeometry args={[.44,.76,36,12]} /><meshStandardMaterial color="#482634" /></mesh>
        {[0,9,-9].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.85,.85,.4,12]} /><meshStandardMaterial color="#ffb244" /></mesh>)}
      </group>)}
    </> : <>
      <group ref={constellation} position={[7,31,-9]} scale={1.45}>
        <lineLoop geometry={lyre}><lineBasicMaterial color="#67dbff" /></lineLoop>
        <points geometry={lyre}><pointsMaterial size={.25} color="#ffe8a6" /></points>
      </group>
      {kit && <group ref={band}>{instruments.map((name,i)=>{
        const p = platforms[(i+1)*8];
        return <mesh key={name} geometry={kit[name]} material={glow} position={[p.x,p.y,p.z-1.35]} />;
      })}</group>}
      {[0,1,2,3,4].map(i=><mesh key={i} geometry={rim} position={[0,31+i*.37,0]} rotation-x={Math.PI/2} scale={14}>
        <meshBasicMaterial color={spectrum[i]} transparent opacity={.32} depthWrite={false} />
      </mesh>)}
    </>}
  </>;
}

/** These ornaments inherit the platform's exact physical offset, including drops. */
export function MovingTrim({ p, index, course }: { p: Platform; index: number; course: CourseDef }) {
  const kit = useKit();
  const pivot = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!pivot.current) return;
    if (course.id === "clockwork") pivot.current.rotation.y = -clockAngle(courseRuntime.time) - index;
    else pivot.current.scale.y = .44+.11*Math.sin(courseRuntime.time*4+index);
  });
  if (!kit) return null;
  return <group position={[p.x,p.y-.32,p.z]} ref={pivot}>
    {course.id === "clockwork" ? <>
      <mesh geometry={kit.Wheel} material={glow} scale={.92}/>
      <mesh position={[0,.02,.27]}><boxGeometry args={[.09,.08,.55]} /><meshBasicMaterial color="#fff1a5" /></mesh>
    </> : p.behavior === "bounce" ? <mesh geometry={kit.Jelly} material={glow} scale={.87} /> :
      <mesh scale={[.83,1.5,.83]}><sphereGeometry args={[1,16,12]} />
        <meshBasicMaterial color="#75fff4" transparent opacity={.38} depthWrite={false} /></mesh>}
  </group>;
}
