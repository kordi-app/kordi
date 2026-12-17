"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import { markModel } from "@/shared/lib/model-source";
import { millrace } from "../../audio/millrace";
import { skyAt } from "../../engine/day-night";
import { worldNow } from "../../world-clock";
import { HallModelLoader, reducedGeometry } from "../hall-model-loader";
import { makeSceneMeshesHook } from "../scene-mesh-kit";
import { useWorldModelUrl } from "../world-model-url";
import { useBuilt } from "../island/shared";
import { Villagers } from "./villagers";
import { forest, landscape } from "./landscape";

const creekCenterZ = 9;
const useTrees = makeSceneMeshesHook("hall-trees.glb", ["Oak_Bark", "Oak_Canopy", "Oak_Canopy_Low"], ["color"]);

function Oaks({ bark, canopy, full }: { bark: T.BufferGeometry; canopy: T.BufferGeometry; full: T.BufferGeometry }) {
  const trees = useBuilt(() => forest(reducedGeometry(bark) ?? bark, canopy, full));
  return <primitive object={trees.group} />;
}

function Creek({ axle }: { axle: T.Vector3 }) {
  const water = useRef<T.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    time: { value: 0 },
    daylight: { value: 1 },
    // The creek plane is rotated -90° about X, so its local Y points north.
    wakeOrigin: { value: new T.Vector2(axle.x, creekCenterZ - axle.z) },
  }), [axle]);
  const nextUpdate = useRef(0);
  useFrame(({ clock }) => {
    if (!water.current) return;
    water.current.uniforms.time.value = clock.elapsedTime;
    if (clock.elapsedTime > nextUpdate.current) {
      water.current.uniforms.daylight.value = 1 - 0.86 * skyAt(worldNow()).night;
      nextUpdate.current = clock.elapsedTime + 0.2;
    }
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.11, creekCenterZ]}>
      <planeGeometry args={[84, 10]} />
      <shaderMaterial
        ref={water}
        uniforms={uniforms}
        vertexShader={`
        varying vec2 p;
        void main(){
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`}
        fragmentShader={`
        varying vec2 p;
        uniform float time;
        uniform float daylight;
        uniform vec2 wakeOrigin;
        void main(){
          vec2 v = p*vec2(1.6,8.);
          float a = sin(v.y+sin(v.x+time)+time*.94);
          float b = sin(v.x*1.3+sin(v.y*.44+time)+time*1.75);
          float flicker = a*b + .13*sin(v.y*4.+v.x+time*2.);
          float wake = length((p-wakeOrigin)*vec2(.75,1.));
          float foam = smoothstep(.68,.94, sin(wake*19.-time*3.))*(1.-smoothstep(.22,1.25,wake));
          vec3 col = mix(vec3(.037,.29,.28),vec3(.16,.53,.48),.48+.22*a+.15*b);
          col += vec3(.58,.61,.54) * (.59*smoothstep(.85,1.,flicker)+foam*.55);
          col *= .68+.32*smoothstep(1.4,2.6,abs(p.x));
          float bank = abs(p.y+smoothstep(4.,12.,abs(p.x))*sin(p.x*.38)*1.4);
          col *= .8+.2*smoothstep(0.,2.,bank);
          col += vec3(.19,.16,.08)*smoothstep(1.6,2.45,bank);
          gl_FragColor=vec4(col*daylight,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}
      />
    </mesh>
  );
}

export default function Yeoul({ player }: { player: T.Vector3 }) {
  const model = useLoader(HallModelLoader, useWorldModelUrl("yeoul.glb"));
  useEffect(() => {
    for (const part of model.scene.children) {
      if (part instanceof T.Mesh) markModel(part.geometry, "models/yeoul.glb");
    }
  }, [model]);
  const axle = model.scene.getObjectByName("Wheel")!.position;
  const trees = useTrees();
  const ground = useBuilt(landscape);
  const panes = useRef<T.MeshStandardMaterial>(null);
  const wheel = useRef<T.Mesh>(null);
  const sound = useRef<ReturnType<typeof millrace>>(null);
  const nextCheck = useRef(0);
  const lights = useRef<T.Group>(null);
  useEffect(
    () => () => {
      sound.current?.dispose();
      sound.current = null;
    },
    [],
  );
  useFrame(({ clock }) => {
    const now = worldNow();
    if (wheel.current) wheel.current.rotation.z = ((now % 20000) * Math.PI) / 10000;
    if (clock.elapsedTime < nextCheck.current) return;
    nextCheck.current = clock.elapsedTime + 0.18;
    sound.current ??= millrace(axle);
    sound.current?.update(player.x, player.y, player.z);
    if (lights.current) {
      const night = skyAt(now).night;
      if (panes.current) panes.current.emissiveIntensity = 0.08 + night * 1.4;
      for (const light of lights.current.children) if (light instanceof T.PointLight) light.intensity = night * 14;
    }
  });
  return (
    <group name="Yeoul Village">
      <primitive object={ground.group} />
      <Creek axle={axle} />
      <Villagers player={player} />
      {trees && <Oaks bark={trees.Oak_Bark} canopy={trees.Oak_Canopy_Low} full={trees.Oak_Canopy} />}
      {model.scene.children.map(
        (part) =>
          part instanceof T.Mesh && (
            <mesh
              key={part.name}
              name={part.name}
              geometry={part.geometry}
              receiveShadow
              castShadow
              ref={part.name === "Wheel" ? wheel : undefined}
              position={part.position}
            >
              {part.name === "Windows" ? (
                <meshStandardMaterial ref={panes} vertexColors emissive="#ffae40" />
              ) : (
                <meshStandardMaterial vertexColors roughness={0.84} />
              )}
            </mesh>
          ),
      )}
      <group ref={lights}>
        <pointLight color="#ffb054" distance={8} position={[-1.8, 2.3, 10]} intensity={0} />
        <pointLight color="#ffd78b" distance={9} position={[8, 2, 0.25]} intensity={0} />
      </group>
    </group>
  );
}
