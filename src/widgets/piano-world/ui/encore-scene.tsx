"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { STAR_STEP, STAR_CYCLE } from "../engine/encore";
import { clockAngle, gearPhase, courseRuntime, goalSpots, type CourseDef, type Platform } from "../engine/course";
import { makeSceneMeshesHook } from "./scene-mesh-kit";
import { floorMap } from "./encore-floor";
import { reefGeometry, reefs } from "./encore-reef";
import { useBuilt } from "./island/shared";

const useKit = makeSceneMeshesHook("encore.glb", ["Jelly", "Whale", "Wheel", "Face", "Pendulum", "Inlay", "Shoal", "Podium"] as const);
const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .42 });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const rim = new THREE.TorusGeometry(1,.018,6,72);
const spectrum = ["#ff797e","#ffb060","#ffed87","#60ffc3","#74dcff","#9d9aff","#f298ff"];
// A single backdrop behind the course, outside the space used by landings.
function DistantLight({ sea }: { sea: boolean }) {
  const uniforms = useMemo(() => ({ time: { value: 0 }, ocean: { value: sea } }), [sea]);
  const material = useRef<THREE.ShaderMaterial>(null);
  useFrame(() => {
    if (material.current) material.current.uniforms.time.value = courseRuntime.time;
  });
  return <mesh position={[0,8,-24]}>
    <planeGeometry args={[116,110]}/>
    <shaderMaterial ref={material} uniforms={uniforms}
      vertexShader={`
        varying vec2 at;
        void main() {
          at = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `}
      fragmentShader={`
        varying vec2 at;
        uniform float time;
        uniform bool ocean;
        void main() {
          vec2 p = at*.13;
          if (ocean) {
            float x = p.x-.34*p.y+.07*sin(1.3*p.x+.24*time);
            float rays = pow(.5+.5*sin(x*6.1+.22*time+sin(3.7*x)),5.)*.17
                       + pow(.5+.5*cos(x*18.3-.35*time),9.)*.06;
            gl_FragColor = vec4(vec3(.009,.075,.155) + vec3(.012,.25,.31) *
              (.17+.16*sin(p.y*.85)+rays),1.);
          } else {
            float y = p.y+.54*p.x + .54*sin(p.x*1.91+.07*time)+.23*sin(3.2*p.x-p.y);
            float band = pow(.5+.5*cos(y*1.39),4.);
            vec3 gas = mix(vec3(.11,.014,.21),vec3(.008,.13,.26),.5+.5*sin(p.x*.86+p.y));
            gl_FragColor = vec4(vec3(.007,.005,.038)+gas*(.14+.36*band),1.);
          }
          #include <colorspace_fragment>
        }
      `}/>
  </mesh>;
}

// Fixed lights show the path even when its stepping stones are dark.
function StarChart({ course }: { course: CourseDef }) {
  const route = useMemo(() => new THREE.BufferGeometry().setFromPoints(
    course.platforms.map(p => new THREE.Vector3(p.x,p.y+.025,p.z))
  ), [course]);
  const links = useMemo(() => new THREE.Line(route, new THREE.LineBasicMaterial({ color: "#97c9ff", transparent: true, opacity: .52, depthWrite: false })), [route]);
  useEffect(() => () => { links.material.dispose(); route.dispose(); }, [links, route]);
  const beacon = useRef<THREE.Group>(null);
  const spark = useRef<THREE.InstancedMesh>(null);
  const particle = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const t = courseRuntime.time;
    beacon.current?.children.forEach((node,i) => {
      node.rotation.y = t*.9 + i;
      node.position.y = course.platforms[(i+1)*8].y + .78 + .09*Math.sin(t*2+i);
      node.scale.setScalar(i < courseRuntime.litStars ? .21 : .4);
    });
    if (spark.current) {
      const head = (t % STAR_CYCLE) / STAR_STEP;
      for (let j=0; j<18; j++) {
        const i = courseRuntime.litStars*8 + Math.min(7.999, Math.max(0, head-j*.043));
        const a = course.platforms[Math.floor(i)], b = course.platforms[Math.floor(i)+1];
        const u = i%1, r = j === 0 ? .15 : .085*(1-j/18);
        particle.makeScale(r,r,r).setPosition(a.x+(b.x-a.x)*u, a.y+(b.y-a.y)*u+.11, a.z+(b.z-a.z)*u);
        spark.current.setMatrixAt(j,particle);
      }
      spark.current.instanceMatrix.needsUpdate = true;
    }
  });
  return <>
    <primitive object={links} />
    <points geometry={route}><pointsMaterial size={.14} color="#c7e6ff"/></points>
    <instancedMesh ref={spark} args={[undefined,undefined,18]} frustumCulled={false}>
      <icosahedronGeometry args={[1,1]}/><meshBasicMaterial color="#fff5a0"/>
    </instancedMesh>
    <group ref={beacon}>{[8,16,24,32].map((index,i) => {
      const p = course.platforms[index];
      return <group key={index} position={[p.x,p.y,p.z-.7]}>
        <mesh><octahedronGeometry/><meshStandardMaterial color="#fffbd5" emissive={spectrum[i+1]} emissiveIntensity={.72}/></mesh>
        <mesh geometry={rim} rotation-x={.55} scale={1.35}><meshBasicMaterial color="#fff0a1"/></mesh>
      </group>;
    })}</group>
  </>;
}
const stars = new THREE.BufferGeometry();
const dust = Array.from({ length: 920 }, (_,i) => [
  Math.sin(i*83.71)*34, (i*.457)%48-2, -7-22*(.5+.5*Math.sin(i*71.8)),
]).flat();
stars.setAttribute("position", new THREE.Float32BufferAttribute(dust,3));

export function stepTint(course: CourseDef, p: Platform, i: number) {
  if (p.kind === "goal") return;
  if (course.id === "symphony") return i>32 ? spectrum[i-33] : p.part !== undefined ? "#ffe09d" : ["#c7daff","#a6ffdf","#ffb5ca","#d4a2ff"][Math.floor(i/8)];
  if ((course.id === "lagoon" || course.id === "clockwork") && p.behavior === "crumble") return "#ff8066";
  if (course.id === "lagoon" && p.behavior === "slide") return "#fbe569";
  if (course.id === "lagoon") return p.behavior === "bounce" ? "#ffa8dd" : p.behavior === "lift" ? "#9affed" : i%2 ? "#55d6ed" : "#93a9ff";
  if (course.id === "clockwork") return p.behavior === "slide" ? "#7ee7d6" : p.behavior === "bounce" ? "#ffa8dd" : "#ffce81";
}

function CoralGarden() {
  const reef = useBuilt(() => reefGeometry(true));
  const grass = useBuilt(() => reefGeometry(false));
  const lacquer = useBuilt(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .53, emissive: "#12233c" }));
  return reefs.map(([x, z, scale, angle], i) => (
    <mesh key={x} position={[x, 0, z]} rotation-y={angle} scale={scale} geometry={i % 2 ? grass : reef} material={lacquer} />
  ));
}

function BandedPlanet() {
  const planet = useBuilt(() => {
    const geometry = new THREE.SphereGeometry(1, 48, 56);
    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const lavender = new THREE.Color("#8366de"), pink = new THREE.Color("#ffacca");
    const color = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) + .028 * Math.sin(5 * pos.getX(i) + 3 * pos.getZ(i));
      color.copy(lavender).lerp(pink, .4 + .28 * Math.sin(10 * h) + .14 * Math.sin(30 * h));
      color.toArray(colors, 3 * i);
    }
    return geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  });
  return <mesh geometry={planet} rotation-x={.25}>
    <meshStandardMaterial vertexColors roughness={.8} emissive="#351850" />
  </mesh>;
}

export function EncoreScene({ course }: { course: CourseDef }) {
  const kit = useKit();
  const floor = useMemo(() => floorMap(course), [course]);
  useEffect(() => () => floor.dispose(), [floor]);
  const { treasure } = goalSpots(course);
  const pendulum = useRef<THREE.Group>(null);
  const shoal = useRef<THREE.Mesh>(null);
  const sky = useRef<THREE.Points>(null);
  const float = useRef<THREE.Group>(null);
  const whale = useRef<THREE.Mesh>(null);
  const wheels = useRef<THREE.Group>(null);
  const sea = course.id === "lagoon";
  const clock = course.id === "clockwork";
  useFrame(() => {
    const t = courseRuntime.time;
    if (pendulum.current) pendulum.current.rotation.z = .48 * Math.sin(t * Math.PI / 2);
    if (shoal.current) {
      shoal.current.position.set(14*Math.sin(t*.26), 6+4*Math.cos(t*.43), -7+1.8*Math.cos(t*.26));
      shoal.current.rotation.y = Math.atan2(.47*Math.sin(t*.26),3.64*Math.cos(t*.26));
    }
    if (sky.current) sky.current.position.y = 1.6*Math.sin(.22*t);
    if (whale.current) {
      const a = t*.13;
      const stroke = t*1.68+.24*Math.sin(t*.72);
      whale.current.position.set(14*Math.sin(a), 11+6*Math.sin(2*a)+.14*Math.sin(stroke), -15+5.6*Math.cos(a));
      whale.current.rotation.set(.09*Math.sin(a), Math.atan2(5.6*Math.sin(a),14*Math.cos(a)),
        .31*Math.cos(2*a)+.042*Math.sin(stroke), "YZX");
      const swim = whale.current.morphTargetInfluences;
      if (swim) {
        swim[0] = Math.cos(stroke);
        swim[1] = -Math.sin(stroke);
      }
    }
    float.current?.children.forEach((o,i) => {
      if (i === 0) o.position.set(-9.85 + .38 * Math.sin(t * .23), 1.82 + .16 * Math.sin(t), -5.52);
      else o.position.set((i%2 ? 1 : -1)*(9+1.4*Math.sin(t*.23+i)), 4+i*7.5+.42*Math.sin(t*1.1+i), -12-i*.9);
      o.scale.y = o.scale.x * (i === 0 ? .8 : 1) * (1 + .14 * Math.cos(t*1.7+i));
      o.rotation.y = t*.2+i;
    });
    wheels.current?.children.forEach((o,i) => {
      o.rotation.z = clockAngle(t)*(i%2 ? -.25 : .25);
    });
  });
  return <>
    {kit && <>
      <mesh geometry={kit.Inlay} material={enamel} position={[treasure.x,treasure.y,treasure.z]} />
      <mesh geometry={kit.Podium} material={glow} position={[treasure.x,treasure.y+.28,0]} />
    </>}
    {/* The high disappearing keys would cast a second, misleading route onto the star chart. */}
    <mesh rotation-x={-Math.PI/2} position-y={-.015} receiveShadow={sea || clock}>
      <circleGeometry args={[18,72]} />
      <meshStandardMaterial color="#b0b0b0" map={floor} roughness={.83} emissive="white" emissiveMap={floor} emissiveIntensity={.49} />
    </mesh>
    <mesh rotation-x={-Math.PI/2} position-y={-.012}>
      <ringGeometry args={[17.88,18,96]}/>
      <meshBasicMaterial color={sea ? "#44c7d1" : clock ? "#e8a864" : "#9674ed"}/>
    </mesh>
    <points ref={sky} geometry={stars}><pointsMaterial size={sea ? .1 : .065} color={sea ? "#7fffff" : clock ? "#ffc368" : "#fffaff"} /></points>
    {sea ? <>
      <DistantLight sea />
      <CoralGarden />
      {kit && <>
        <group ref={float}>{[0,1,2,3].map(i=><mesh key={i} geometry={kit.Jelly} scale={i === 0 ? .72 : 1.68} material={glow} />)}</group>
        <mesh ref={shoal} geometry={kit.Shoal} material={glow} />
        <mesh ref={whale} args={[kit.Whale, enamel]} scale={2.15} />
      </>}
    </> : clock ? <>
      {kit && <>
        <mesh geometry={kit.Wheel} material={enamel} scale={[1.46,.16,1.46]} />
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
        {[0,9,-9,-14.78].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.85,.85,.4,12]} /><meshStandardMaterial color="#ffb244" /></mesh>)}
      </group>)}
    </> : <>
      <DistantLight sea={false} />
      <StarChart course={course} />
      {[[9,-3,-13,2.35],[-10,10,-14,3.1],[12,22,-16,2.35],[-9.6,1.08,-5.95,.93]].map(([x,y,z,r],i) => (
        <group key={x} position={[x,y,z]} rotation-z={i%2 ? -.4 : .36} scale={r}>
          {i === 3 ? <BandedPlanet /> : <mesh><sphereGeometry args={[1,40,24]}/>
            <meshStandardMaterial color={["#9c6ac8","#346cbb","#cf627e"][i]} roughness={.66}/>
          </mesh>}
          <group rotation-x={-1.32}>
            <mesh><ringGeometry args={[1.22,1.67,80]}/>
              <meshBasicMaterial color="#c995ff" transparent opacity={.29} side={THREE.DoubleSide} depthWrite={false}/>
            </mesh>
            <mesh geometry={rim} scale={1.75}><meshBasicMaterial color="#ffdb96"/></mesh>
          </group>
        </group>
      ))}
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
    if (course.id === "clockwork") pivot.current.rotation.y = -gearPhase(course,index,courseRuntime.time);
    else pivot.current.scale.y = .44+.11*Math.sin(courseRuntime.time*4+index);
  });
  if (!kit) return null;
  if (p.behavior === "slide" && course.id === "lagoon") {
    return <mesh position={[p.x,p.y+.012,p.z]} rotation-x={-Math.PI/2}>
      <ringGeometry args={[.36,.42,32]} /><meshBasicMaterial color="#fffed0"/>
    </mesh>;
  }
  return <group position={[p.x,p.y-.32,p.z]} ref={pivot}>
    {course.id === "clockwork" ? <>
      <mesh geometry={kit.Wheel} material={glow} scale={.92}/>
      <mesh position={[0,.02,.27]}><boxGeometry args={[.09,.08,.55]} /><meshBasicMaterial color="#fff1a5" /></mesh>
    </> : p.behavior === "bounce" ? <mesh geometry={kit.Jelly} material={glow} scale={.58} /> :
      <mesh scale={[.5,1,.5]}><sphereGeometry args={[1,16,12]} />
        <meshBasicMaterial color="#75fff4" transparent opacity={.38} depthWrite={false} /></mesh>}
  </group>;
}
