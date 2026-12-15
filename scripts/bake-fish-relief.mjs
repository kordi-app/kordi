// Bake the GLBs' upper and lower surfaces once. The water pass needs only
// one RGB texture for the whole school, including on low-end mobile devices.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const dir = new URL("../public/world/fish/", import.meta.url);
const species = Object.keys(JSON.parse(await readFile(new URL("../src/widgets/piano-world/lib/fishing-encounters.json", import.meta.url))).species).filter(id => id !== "bellTrout").sort(); // shares the trout silhouette
const grid = 9, ss = 2, w = 64 * ss, h = 112 * ss;
if (species.length !== grid ** 2) throw new Error("Update shadow atlas layout");
const pixels = Buffer.alloc(w * h * grid ** 2 * 3);
const loader = new GLTFLoader();
for (const [tile, id] of species.entries()) {
  const bytes = await readFile(new URL("models/" + id + ".glb", dir));
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
  const mesh = scene.getObjectByName(id).geometry;
  const position = mesh.attributes.position;
  // Local +X points to the nose. A seahorse hovers upright, showing its flank.
  const points = Array.from({length: position.count}, (_,i) => id === "seahorse"
    ? [position.getX(i), position.getY(i), position.getZ(i)]
    // A slight bank keeps vertical tail fins visible from above.
    : [position.getZ(i)*.97 + position.getY(i)*.24, position.getX(i), position.getY(i)*.97 - position.getZ(i)*.24]);
  // These two sculptures already pose the spine in an S. Remove that pose
  // in the top-down projection only, leaving the fins and crest attached.
  if (id === "oarfish" || id === "morayEel") {
    const tail = points.reduce((min,p) => Math.min(min,p[1]), Infinity);
    for (const p of points) {
      const t = Math.min(1, (p[1]-tail) / (id === "oarfish" ? 3.38 : 2.4));
      // Match the lateral and vertical stations in north-ocean and south-coastal.
      const side = id === "oarfish" ? .15*Math.sin(2*Math.PI*t) : .27*Math.sin(2.55*Math.PI*t+.2);
      const rise = id === "oarfish" ? .22*Math.sin(2.3*Math.PI*t-.6) : .17*Math.sin(2.24*Math.PI*t-.6)+.09*t;
      p[0] -= .97*side + .24*rise;
      p[2] -= .97*rise - .24*side;
    }
  }
  const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
  for (const p of points) for (let k=0;k<3;k++) {
    lo[k] = Math.min(lo[k],p[k]);
    hi[k] = Math.max(hi[k],p[k]);
  }
  const [width,length,depth] = hi.map((v,k)=>v-lo[k]);
  const span = Math.min(w*.81, Math.max(w*.25,h*.81*width/length));
  const reach = Math.min(h*.81, Math.max(h*.49,span*length/width));
  for (const p of points) {
    p[0] = w/2 + ((p[0]-lo[0])/width-.5)*span;
    p[1] = h/2 - ((p[1]-lo[1])/length-.5)*reach;
    p[2] = (p[2]-lo[2])/depth;
  }
  const top = new Float32Array(w*h).fill(-1);
  const bottom = new Float32Array(w*h).fill(2);
  const vertex = i => points[mesh.index ? mesh.index.getX(i) : i];
  for (let i=0;i<(mesh.index?.count ?? points.length);i+=3) {
    const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
    const dx=b[0]-a[0], dy=b[1]-a[1], ex=c[0]-a[0], ey=c[1]-a[1];
    const det = dx*ey-dy*ex;
    if (Math.abs(det)<1e-7) continue;
    const x1=Math.max(a[0],b[0],c[0]), y1=Math.max(a[1],b[1],c[1]);
    for(let y=Math.floor(Math.min(a[1],b[1],c[1]));y<=y1;y++) {
      for(let x=Math.floor(Math.min(a[0],b[0],c[0]));x<=x1;x++) {
        const u=((x+.5-a[0])*ey-(y+.5-a[1])*ex)/det;
        const v=(dx*(y+.5-a[1])-dy*(x+.5-a[0]))/det;
        if(u<0 || v<0 || u+v>1) continue;
        const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]), j=y*w+x;
        top[j]=Math.max(top[j],z);
        bottom[j]=Math.min(bottom[j],z);
      }
    }
  }
  if (!top.some(v=>v>0)) throw new Error(id);
  for (let j=0;j<w*h;j++) {
    if (top[j]<0) continue;
    const offset = ((Math.floor(tile/grid)*h+Math.floor(j/w))*grid*w+(tile%grid)*w+j%w)*3;
    pixels[offset]=255;
    pixels[offset+1]=Math.round(255*top[j]);
    pixels[offset+2]=Math.round(255*(top[j]-bottom[j]));
  }
}
await sharp(pixels,{raw:{width:grid*w,height:grid*h,channels:3}})
  .resize(grid*w/ss,grid*h/ss).png().toFile(new URL("relief-v1.png",dir).pathname);
