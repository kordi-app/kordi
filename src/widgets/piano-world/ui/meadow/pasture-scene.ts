import * as T from "three";
import { buildPlantings, plantings } from "./plantings";
import { randomStream, smooth } from "../../engine/meadow";
import { bales, barn, belfry, lambHomes, pastureGate, pastureHeight, pastureTrails, poplars, rails } from "../../engine/pasture";

const paths = pastureTrails.flatMap(path => path.slice(1).map(([x, z], i) => {
  const dx = path[i][0] - x, dz = path[i][1] - z;
  return { x, z, dx, dz, lengthSq: dx * dx + dz * dz };
}));

function trail(x: number, z: number) {
  let d = Infinity;
  for (const lane of paths) {
    const a = x - lane.x, b = z - lane.z;
    const t = T.MathUtils.clamp((a * lane.dx + b * lane.dz) / lane.lengthSq, 0, 1);
    d = Math.min(d, (a - lane.dx * t) ** 2 + (b - lane.dz * t) ** 2);
  }
  return Math.sqrt(d) + .135 * Math.sin(x * 1.3 + z * .9);
}

function hills() {
  const mesh = new T.PlaneGeometry(80, 80, 168, 168).rotateX(-Math.PI / 2);
  const p = mesh.getAttribute("position");
  const colors = new Float32Array(p.count * 3), tint = new T.Color();
  const gold = new T.Color("#e5bd53"), green = new T.Color("#91b346"), track = new T.Color("#eab57b");
  const heather = new T.Color("#a47c86"), rand = randomStream(714);
  const spread = (a: number) => a + Math.sign(a) * Math.max(0, Math.abs(a) - 28) ** 2 * .32;
  for (let i = 0; i < p.count; i++) {
    const x = spread(p.getX(i)), z = spread(p.getZ(i));
    const far = smooth((Math.max(Math.abs(x), Math.abs(z)) - 26) / 20);
    const ridge = 11 + 5 * Math.sin(x * .35 + z * .35) + 3 * Math.cos(z * .43 - x * .27);
    p.setXYZ(i, x, pastureHeight(x, z) + ridge * far, z);
    const patch = .55 + .29 * Math.sin(.52 * x + .33 * z) + .16 * Math.sin(.61 * z - .47 * x);
    tint.copy(green).lerp(gold, patch).lerp(track, 1 - smooth((trail(x, z) - .82) / .72));
    tint.lerp(heather, far).multiplyScalar(.94 + .085 * rand()).toArray(colors, i * 3);
  }
  mesh.setAttribute("color", new T.BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  return mesh;
}

type Placement = { x: number; z: number; size: number; yaw: number; pitch: number };

export function buildPasture(farm: T.Group, flowers: T.Group) {
  const group = new T.Group();
  group.name = "Sunset Bell Pasture";
  const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: .89, side: T.DoubleSide });
  const brass = new T.MeshStandardMaterial({ vertexColors: true, metalness: .23, roughness: .36 });
  const time = { value: 0 };
  const floor = new T.Mesh(hills(), matte);
  floor.receiveShadow = true;
  group.add(floor);
  const geometry = (model: T.Group, name: string) => {
    const part = model.getObjectByName(name);
    if (!(part instanceof T.Mesh)) throw new Error("Missing pasture model " + name);
    return part.geometry as T.BufferGeometry;
  };
  const bell = new T.Mesh(geometry(farm, "SwingBell"), brass);
  bell.position.set(belfry.x, pastureHeight(belfry.x, belfry.z) + 6.8, belfry.z);
  bell.castShadow = true;
  group.add(bell);

  const plots = new Map<string, Placement[]>();
  function add(name: string, x: number, z: number, size = 1, yaw = 0, pitch = 0) {
    if (!plots.has(name)) plots.set(name, []);
    plots.get(name)!.push({ x, z, size, yaw, pitch });
  }
  add("BellTower", belfry.x, belfry.z);
  add("Barn", barn.x, barn.z);
  for (const side of [-1, 1]) add("Gatepost", side * 2.8, pastureGate.z);
  const rand = randomStream(51399);
  for (const { x, z, yaw } of rails) {
    const dx = 1.5 * Math.cos(yaw), dz = -1.5 * Math.sin(yaw);
    const slope = (pastureHeight(x + dx, z + dz) - pastureHeight(x - dx, z - dz)) / 3;
    add("Rail", x, z, 1, yaw, Math.atan(slope));
  }
  for (const [x, z] of bales) add("Hay", x, z, 1, rand() * 2.2 - 1.1);
  for (const [x, z] of poplars) add("Poplar", x, z, .78 + .39 * rand(), rand() * 6);
  for (let i = 0; i < 156; i++) {
    const angle = rand() * Math.PI * 2, r = 1.12 + .53 * rand();
    const x = r * 27 * Math.sign(Math.cos(angle)) * Math.sqrt(Math.abs(Math.cos(angle)));
    const z = r * 28 * Math.sign(Math.sin(angle)) * Math.sqrt(Math.abs(Math.sin(angle)));
    if (z > 25 && Math.abs(x) < 7) continue;
    add("Poplar", x, z, .67 + rand() * .83, angle);
  }
  const plants = plantings(pastureHeight);
  // Group wildflowers by colour and leave the duelling areas and tracks open.
  for (let i = 0; i < 5000; i++) {
    const x = rand() * 62 - 31, z = rand() * 62 - 31;
    if (trail(x, z) < 1.31) continue;
    const short = lambHomes.some(home => Math.hypot(x - home.x, z - home.z) < 3.7);
    const factor = .84 + .28 * Math.sin(x * .9 - z * .45);
    plants.add("Grass", x, z, factor * (short ? .38 : .92) * (.57 + rand()), rand() * 6.28);
    if (short || rand() > .038) continue;
    const name = ["Sage", "Poppy", "Daisy"][i % 3];
    for (let n = 0; n < 8; n++) {
      const u = x + 2 * rand() - 1, v = z + 1.52 * rand() - .76;
      if (trail(u, v) > 1.07) plants.add(name, u, v, .56 + rand() * .53, rand() * 6.28);
    }
  }
  const flora = buildPlantings(group, plants.kinds, name => geometry(flowers, name), matte, time);
  const matrix = new T.Object3D(), batches: T.InstancedMesh[] = [];
  for (const [name, items] of plots) {
    const batch = new T.InstancedMesh(geometry(farm, name), matte, items.length);
    batch.name = name;
    batch.castShadow = true;
    batch.receiveShadow = true;
    items.forEach(({ x, z, size, yaw, pitch }, i) => {
      matrix.position.set(x, pastureHeight(x, z), z);
      matrix.rotation.set(0, yaw, pitch, "YXZ");
      matrix.scale.setScalar(size);
      matrix.updateMatrix();
      batch.setMatrixAt(i, matrix.matrix);
    });
    group.add(batch);
    batches.push(batch);
  }
  return {
    group,
    tick(x: number, z: number, seconds: number, camera: T.Camera) {
      flora.tick(x, z, seconds, camera);
      bell.rotation.z = .22 * Math.sin(seconds * 1.78);
    },
    dispose() {
      flora.dispose();
      for (const mesh of batches) mesh.dispose();
      for (const resource of [floor.geometry, matte, brass]) resource.dispose();
    },
  };
}
