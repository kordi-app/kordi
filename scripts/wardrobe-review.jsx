// Render the live character from four directions, then layer each accessory
// over successive groups of four garments for visual inspection.
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { KordiModel } from "../src/entities/character/ui/kordi-model";
import { HAT_IDS, ACCESSORY_IDS, PET_IDS, DEFAULT_APPEARANCE } from "../src/entities/character/model/catalog";
import { TAILOR_STOCK } from "../src/entities/character/model/tailor";
import { useWardrobeSculpt } from "../src/entities/character/ui/blender-wardrobe";

window.catalogue = [...HAT_IDS, ...ACCESSORY_IDS, ...PET_IDS, ...Object.values(TAILOR_STOCK).flat()];
for (let offset = 0; offset < TAILOR_STOCK.garment.length; offset += 4) {
  for (const id of [...ACCESSORY_IDS, ...TAILOR_STOCK.trinket]) window.catalogue.push(id + "_" + offset);
}
const root = createRoot(document.querySelector("#app"));
const motion = { current: { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 } };

function Fit({ id, garment, appearance, tailoring }) {
  const item = useWardrobeSculpt(id === "moon-whale" ? "kordi" : id);
  const cloth = useWardrobeSculpt(garment ?? "kordi");
  const body = useWardrobeSculpt("kordi");
  if (!item || !body || !cloth) return null;
  return <group name="dressed"><KordiModel appearance={appearance}
    tailoring={{ ...tailoring, garment }} motion={motion}/></group>;
}

function Review({ name, ready }) {
  const [id, offset] = name.split("_");
  const appearance = { ...DEFAULT_APPEARANCE, hat: HAT_IDS.includes(id) ? id : null,
    accessory: ACCESSORY_IDS.includes(id) ? id : null, pet: PET_IDS.includes(id) ? id : null };
  const tailoring = Object.fromEntries(Object.entries(TAILOR_STOCK).map(([k,v]) => [k, v.includes(id) ? id : null]));
  const angles = offset ? [0, .28, 0, -.18] : [0, Math.PI/2, Math.PI, Math.PI+.45];
  let frames = 0;
  useFrame(({ gl, clock, scene }) => {
    clock.elapsedTime = 1.28;
    if (scene.getObjectsByProperty("name","dressed").length === 4 && ++frames === 12) ready(gl.domElement.toDataURL());
  }, -1);
  return <>
    <hemisphereLight args={["#fffaff","#ead3ce",1.6]}/>
    <directionalLight position={[-3,5,4]} intensity={2.2}/>
    <directionalLight position={[3,2,-3]} intensity={2}/>
    {angles.map((angle,i) => <group key={i} position-x={(i-1.5)*2.45} rotation-x={offset ? .17 : i===3 ? .64 : .09}>
      <group rotation-y={angle} position-y={-.96}>
        <Fit id={id} appearance={appearance} tailoring={tailoring}
          garment={offset ? TAILOR_STOCK.garment[i+Number(offset)] : tailoring.garment}/>
      </group>
    </group>)}
  </>;
}

window.portrait = name => new Promise(ready => root.render(
  <Canvas flat orthographic camera={{position:[0,0,8],zoom:102}}
    gl={{alpha:true,antialias:true,preserveDrawingBuffer:true}}>
    <Review key={name} name={name} ready={ready}/>
  </Canvas>));
