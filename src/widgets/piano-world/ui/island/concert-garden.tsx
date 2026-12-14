"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { hash, LAMPS } from "../../engine/island";
import { CASE_FRONT, CASE_H, SPAWN } from "../../engine/layout";
import { FLOWER_BEDS } from "../../engine/nature";
import { makeSceneMeshesHook } from "../scene-mesh-kit";
import { quality } from "../quality";
import { roundedRect } from "./shared";

const useCarvings = makeSceneMeshesHook("concert-garden.glb", ["Lyre", "Parterre"] as const);

/** Inset into the dark front wall beneath the keys, left of the arrival point. */
function CaseInscription() {
  // Keep the right edge clear of the avatar, including on portrait screens.
  const width = useThree(({ size }) => Math.min(3.94, Math.max(1.5, size.width / 120 - 1.22)));
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#2f251c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '42px Georgia, "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#d7b578";
    ctx.fillText("Come to me, all you who are weary and burdened, and I will give you rest.  ·  Matthew 11:28",
      canvas.width / 2, canvas.height / 2, canvas.width - 36);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[SPAWN.x - 1.14 - width / 2, CASE_H / 2, CASE_FRONT + .006]}>
      <planeGeometry args={[width, CASE_H - .006]}/>
      <meshBasicMaterial map={map} toneMapped={false}/>
    </mesh>
  );
}

// This local map keeps fine grout and brass lines sharp without enlarging the island map.
function paving() {
  const canvas = document.createElement("canvas");
  const unit = quality.tier === "high" ? 40 : 28;
  canvas.width = 68*unit;
  canvas.height = 24*unit;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(unit,unit);
  ctx.translate(34,9);
  ctx.fillStyle = "#afa18b";
  ctx.fillRect(-34,-9,68,24);
  for (let row=0; row<16; row++) {
    const y = -8.2 + row*1.5;
    let x = -36+hash(row,502);
    for (let i=0; x<34; i++) {
      const seed = row*101+i;
      const w = 1.65+hash(seed,8)*1.2;
      const tint = Math.floor(186+hash(seed,54)*24);
      const slab = ctx.createLinearGradient(x,y,x,y+1.5);
      slab.addColorStop(0,"#fff3d9");
      slab.addColorStop(.055,`rgb(${tint+5},${tint+11},${tint+14})`);
      slab.addColorStop(.93,`rgb(${tint-6},${tint-1},${tint+7})`);
      slab.addColorStop(1,"#988d88");
      ctx.fillStyle = slab;
      ctx.beginPath();
      ctx.roundRect(x+.018,y+.017,w-.036,1.466,.06+hash(seed,15)*.05);
      ctx.fill();
      // Pale, broken veins follow a different cut of marble on each slab.
      ctx.save();
      ctx.clip();
      for (let k=0; k<2; k++) {
        let v = y + hash(seed,67+k)*1.55;
        ctx.beginPath();
        ctx.moveTo(x,v);
        for (let step=1; step<=18; step++) {
          v += (hash(seed,90+k*20+step)-.55)*.21;
          ctx.lineTo(x+w*step/18,v);
        }
        ctx.strokeStyle="#7a829923";
        ctx.lineWidth=.067;
        ctx.stroke();
        ctx.strokeStyle="#fffaf491";
        ctx.lineWidth=.028;
        ctx.stroke();
      }
      ctx.restore();
      for(let j=0;j<12;j++){
        ctx.fillStyle = j%3 ? "#79563c19" : "#fff7e7a0";
        ctx.fillRect(x+.1+hash(seed,21+j)*(w-.22),y+.1+hash(seed,40+j)*1.25,.027+hash(j,72)*.06,.028);
      }
      x += w;
    }
  }
  const gold = "#d5a557", jade = "#437d7a", ivory = "#fff1cd";
  function circle(x:number,y:number,r:number,color:string,width=0) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    if(width) { ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke(); }
    else { ctx.fillStyle=color; ctx.fill(); }
  }
  // Piano apron and the two borders of the promenade.
  for(const y of [-7.6,-3.55,3.16,13.6]) {
    ctx.fillStyle="#ac8154";
    ctx.fillRect(-30,y-.08,60,.16);
    ctx.fillStyle=ivory;
    ctx.fillRect(-30,y-.05,60,.04);
    for(let i=-28;i<=28;i+=2) {
      circle(i,y,.14,gold);
      circle(i,y,.093,jade);
    }
  }
  for (const z of [-4.06, 3.8]) {
    ctx.fillStyle="#546f7e";
    ctx.fillRect(-28,z-.135,56,.27);
    ctx.fillStyle=gold;
    for (const edge of [-.15,.12]) ctx.fillRect(-28,z+edge,56,.03);
    for (let i=-27; i<=27; i+=2) {
      ctx.save();
      ctx.translate(i,z);
      ctx.rotate(Math.PI/4);
      ctx.fillRect(-.17,-.17,.34,.34);
      ctx.fillStyle=ivory;
      ctx.fillRect(-.105,-.105,.21,.21);
      ctx.restore();
    }
  }
  const shade=ctx.createLinearGradient(0,2.65,0,3.82);
  shade.addColorStop(0,"#312332ca");
  shade.addColorStop(1,"#38233900");
  ctx.fillStyle=shade;
  ctx.fillRect(-26.55,2.65,53.1,1.17);
  // A brass stave with enamel note heads crosses the plaza.
  for(let i=0;i<5;i++){
    ctx.fillStyle="#ac875d";
    ctx.fillRect(-28,10.15+i*.42,56,.064);
  }
  for(let i=0;i<26;i++){
    const x = i*2.12-26.5, y=10.18+((i*3)%5)*.42;
    ctx.fillStyle="#89704d";
    ctx.fillRect(x+.191,y-1,.051,1);
    ctx.beginPath(); ctx.ellipse(x,y,.26,.18,-.46,0,Math.PI*2); ctx.fill();
  }
  for(let i=0;i<460;i++) {
    const x = hash(i,51)*61-30.5;
    const y = i%2 ? -8+hash(i,57)**2*4 : 4.1+hash(i,56)*9;
    ctx.fillStyle=i%4 ? "#e9a3a5a6" : "#9c9e57a1";
    ctx.beginPath(); ctx.ellipse(x,y,.11,.053,hash(i,55)*Math.PI,0,Math.PI*2); ctx.fill();
  }
  // Continue the lamp footings on the portion covered by this paving.
  for (const { x, z } of LAMPS) {
    circle(x,z,.5,"#a99d86");
    circle(x,z,.4,"#d6ccb8");
    circle(x,z,.32,"#ae874d",.035);
    circle(x,z,.23,"#77664e");
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.repeat.set(1/68,1/24);
  map.offset.set(.5,15/24);
  return map;
}

function Carvings() {
  const kit = useCarvings();
  const beds = useRef<THREE.InstancedMesh>(null);
  const trim = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!beds.current || !trim.current) return;
    const matrix = new THREE.Matrix4();
    FLOWER_BEDS.forEach(({x,z},i)=>beds.current!.setMatrixAt(i,matrix.makeRotationY(i%2*Math.PI).setPosition(x,0,z)));
    for(let i=0;i<8;i++) trim.current.setMatrixAt(i,matrix.makeTranslation((i-3.5)*6.4,.413,-2.775));
    beds.current.instanceMatrix.needsUpdate = trim.current.instanceMatrix.needsUpdate = true;
  }, [kit]);
  if (!kit) return null;
  return <group dispose={null}>
    <instancedMesh ref={beds} args={[kit.Parterre,undefined,FLOWER_BEDS.length]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={.86} side={THREE.DoubleSide}/>
    </instancedMesh>
    <instancedMesh ref={trim} args={[kit.Lyre,undefined,8]}>
      <meshStandardMaterial vertexColors roughness={.3} metalness={.25} side={THREE.DoubleSide}/>
    </instancedMesh>
  </group>;
}

function PetalDrift() {
  const swarm = useRef<THREE.InstancedMesh>(null);
  const motion = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const temp = useMemo(()=>new THREE.Object3D(),[]);
  useFrame(({clock, camera})=>{
    const petals=swarm.current;
    if (!petals) return;
    petals.visible = !motion.matches && Math.abs(camera.position.x) < 85 && Math.abs(camera.position.z) < 85;
    if (!petals.visible) return;
    const time=clock.elapsedTime;
    for(let i=0;i<petals.count;i++) {
      const a = i*2.39996;
      const u = (i*.618+time*(.078+.015*Math.sin(a)))%1;
      temp.position.set(27*Math.sin(a)+u*4+.5*Math.sin(time+a), 5*(1-u), -12+u*8+2.5*Math.sin(2*a)+.31*Math.cos(a+time));
      temp.rotation.set(a+time*1.6,a,time*1.12+a);
      const size=.12*Math.min(1,u*10,(1-u)*8);
      temp.scale.set(size,.53*size,1);
      temp.updateMatrix();
      petals.setMatrixAt(i,temp.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  });
  return <instancedMesh ref={swarm} args={[undefined,undefined,48]} frustumCulled={false}>
    <circleGeometry args={[1,6]}/><meshStandardMaterial side={THREE.DoubleSide} color="#ffb6c5"/>
  </instancedMesh>;
}

export function ConcertGarden() {
  const floor = useMemo(()=>roundedRect(-33.2,33.2,-8.2,14.2,5.4),[]);
  const map = useMemo(() => paving(),[]);
  useEffect(()=>()=>{ floor.dispose(); map.dispose(); },[floor,map]);
  return <>
    <mesh geometry={floor} rotation-x={-Math.PI/2} position-y={-.004} receiveShadow>
      <meshStandardMaterial map={map} roughness={.53}/>
    </mesh>
    <CaseInscription/>
    <Carvings/>
    <PetalDrift/>
  </>;
}
