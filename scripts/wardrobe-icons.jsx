import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { NoToneMapping } from "three";
import { Hat, Accessory } from "../src/entities/character/ui/character-parts";
import { WhaleSculpt } from "../src/entities/character/ui/whale-sculpt";
import { useWardrobeSculpt } from "../src/entities/character/ui/blender-wardrobe";
import { HAT_IDS, ACCESSORY_IDS, PET_IDS } from "../src/entities/character/model/catalog";

window.catalogue = [...HAT_IDS, ...ACCESSORY_IDS, ...PET_IDS];

function Wearable({ id }) {
  const parts = useWardrobeSculpt(id);
  const fire = useWardrobeSculpt("crown-fire");
  if (!parts || !fire) return null;
  // The full-size clock dial and wings extend well beyond a small icon.
  // Frame these effects close to the engraving for the inventory only.
  if (id === "chrono-crown" || id === "maestro-crown") {
    const geometry = name => parts.find(p => p.name === name).geometry;
    return <group position-y={1.37}>
      <mesh geometry={geometry("Engraving")}><meshStandardMaterial vertexColors roughness={.28} metalness={.28}/></mesh>
      {id === "chrono-crown" ? <>
        <mesh geometry={geometry("Dial")} position={[0,.03,-.34]} scale={.51} rotation-x={Math.PI/2}><meshBasicMaterial vertexColors/></mesh>
        {[-1,1].map(s=><mesh key={s} position={[s*.094,.06,.31]} geometry={geometry("Gear")} rotation-x={Math.PI/2}><meshBasicMaterial vertexColors/></mesh>)}
      </> : [-1,1].map(s=><group key={s}>
        <mesh geometry={geometry("Wing")} position={[s*.19,-.02,-.16]} scale={[s*.32,.46,.46]}><meshBasicMaterial vertexColors/></mesh>
        <mesh geometry={geometry("Note")} position={[s*.22,.32,0]}><meshBasicMaterial vertexColors/></mesh>
      </group>)}
    </group>;
  }
  return HAT_IDS.includes(id) ? <Hat hat={id}/> : <Accessory accessory={id}/>;
}

function Portrait({ id, ready }) {
  const [pitch, yaw] = {
    "gold-necklace": [.64, -.14], glasses: [.14, -.17], flower: [.28, .7],
    "tide-crown": [.46, -.08], "chrono-crown": [.24, -.24], "maestro-crown": [.12, 0],
    "musicbox-brooch": [.13, -.2], "moon-whale": [.24, -1.1],
  }[id] ?? [.34,-.24];
  let frames = 0;
  useFrame(({scene, clock, gl}) => {
    clock.elapsedTime = id === "tide-crown" ? .49 : .42;
    if (scene.getObjectByName("item")?.children.length && ++frames === 6) ready(gl.domElement.toDataURL());
  }, -1);
  return <>
    <hemisphereLight args={["#fffaff","#ead3ce",1.6]}/>
    <directionalLight position={[-3,5,4]} intensity={2.2}/>
    <directionalLight position={[3,2,-3]} intensity={2}/>
    <group rotation={[pitch,yaw,0]}>
      <group name="item" position-y={HAT_IDS.includes(id) ? -1.4 : PET_IDS.includes(id) ? 0 : -.78}>
        {id === "moon-whale" ? <group scale={.21}><WhaleSculpt calf stroke={{current:.35}} /></group> : <Wearable id={id}/>}
      </group>
    </group>
  </>;
}

const root = createRoot(document.querySelector("#app"));
window.portrait = id => new Promise(ready => {
  root.render(<Canvas flat orthographic camera={{position:[0,0,8],zoom:360}}
    gl={{alpha:true,antialias:true,preserveDrawingBuffer:true,toneMapping:NoToneMapping}}>
    <Portrait key={id} id={id} ready={ready}/>
  </Canvas>);
});
