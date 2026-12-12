"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { hash, LAMPS } from "../../engine/island";
import { SPAWN } from "../../engine/layout";
import { FLOWER_BEDS } from "../../engine/nature";
import { makeSceneMeshesHook } from "../scene-mesh-kit";
import { quality } from "../quality";
import { roundedRect } from "./shared";

const useCarvings = makeSceneMeshesHook("concert-garden.glb", ["Lyre", "Parterre"] as const);

// A shallow inscription follows the lower rim of the medallion at spawn.
function inscribeRim(ctx: CanvasRenderingContext2D) {
  const verse = "Come to me, all you who are weary and burdened, and I will give you rest.  ·  Matthew 11:28";
  ctx.save();
  ctx.translate(SPAWN.x, 6.42);
  ctx.scale(.01, .01);
  ctx.font = '17.5px Georgia, "Times New Roman", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const radius = 246;
  const widths = Array.from(verse, letter => ctx.measureText(letter).width + .6);
  const length = widths.reduce((sum, w) => sum + w, 0);
  const fit = Math.min(1, radius * 2.74 / length);
  let cursor = -length / 2;
  for (const [i, width] of widths.entries()) {
    ctx.save();
    ctx.rotate(-(cursor + width / 2) * fit / radius);
    ctx.scale(fit, 1);
    ctx.fillStyle = "rgba(24,48,43,.26)";
    ctx.fillText(verse[i], 0, radius + 1.8);
    ctx.fillStyle = "rgba(255,232,177,.32)";
    ctx.fillText(verse[i], 0, radius);
    ctx.restore();
    cursor += width;
  }
  ctx.restore();
}

// Work in metres, with the tesserae centred on middle C. This local map
// keeps fine grout and brass lines sharp without enlarging the island map.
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
      const tint = Math.floor(208+hash(seed,54)*22);
      const slab = ctx.createLinearGradient(x,y,x,y+1.5);
      slab.addColorStop(0,"#fff3d9");
      slab.addColorStop(.055,`rgb(${tint+9},${tint+1},${tint-13})`);
      slab.addColorStop(.93,`rgb(${tint+2},${tint-6},${tint-18})`);
      slab.addColorStop(1,"#c1ac91");
      ctx.fillStyle = slab;
      ctx.beginPath();
      ctx.roundRect(x+.018,y+.017,w-.036,1.466,.06+hash(seed,15)*.05);
      ctx.fill();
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
  const shade=ctx.createLinearGradient(0,2.74,0,3.52);
  shade.addColorStop(0,"#53372988");
  shade.addColorStop(1,"#54312200");
  ctx.fillStyle=shade;
  ctx.fillRect(-26.55,2.74,53.1,.78);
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
  ctx.save();
  ctx.translate(SPAWN.x,6.42);
  circle(0,0,2.79,"#916c44",.038);
  circle(0,0,2.68,gold);
  circle(0,0,2.60,jade);
  circle(0,0,2.32,ivory);
  circle(0,0,2.23,gold,.05);
  for (let i = 12; i <= 36; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 24);
    if (i % 3 === 0) circle(0,2.46,.068,ivory);
    else { ctx.fillStyle = gold; ctx.fillRect(-.022,2.36,.044,.2); }
    ctx.restore();
  }
  // Inlaid Latin cross, upright from the arrival camera.
  const cross = new Path2D("M-.24 -1.87 H.24 V-.76 H1.26 V-.28 H.24 V1.87 H-.24 V-.28 H-1.26 V-.76 H-.24 Z");
  ctx.lineJoin = "round";
  ctx.lineWidth = .145;
  ctx.strokeStyle = "#a97e43";
  ctx.stroke(cross);
  ctx.lineWidth = .104;
  ctx.strokeStyle = "#e7be73";
  ctx.stroke(cross);
  const enamel = ctx.createLinearGradient(-.7,-1.8,.7,1.8);
  enamel.addColorStop(0,"#76a69c");
  enamel.addColorStop(.55,jade);
  enamel.addColorStop(1,"#305f60");
  ctx.fillStyle = enamel;
  ctx.fill(cross);
  ctx.restore();
  for(let i=0;i<460;i++) {
    const x = hash(i,51)*61-30.5;
    const y = i%2 ? -8+hash(i,57)**2*4 : 4.1+hash(i,56)*9;
    if (Math.hypot(x - SPAWN.x, y - 6.42) < 2.83) continue;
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
  inscribeRim(ctx);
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
      <meshStandardMaterial map={map} roughness={.84}/>
    </mesh>
    <Carvings/>
    <PetalDrift/>
  </>;
}
