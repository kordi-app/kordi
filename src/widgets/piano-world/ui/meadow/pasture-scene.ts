import * as T from "three";
import { buildPlantings, plantings } from "./plantings";
import { randomStream, smooth } from "../../engine/meadow";
import { bales, barn, gatepostHeight, lambHomes, pastureBounds, pastureGate, pastureHeight, pastureTrails, rails } from "../../engine/pasture";

const driveway = [[barn.x, pastureBounds.zMin], [barn.x, barn.z]];
const paths = [...pastureTrails, driveway].flatMap(path => path.slice(1).map(([x, z], i) => {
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

function distanceOutside(x: number, z: number) {
  return Math.max(Math.abs(x) - pastureBounds.x, Math.abs(z) - pastureBounds.zMax);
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
    // Keep the steep backdrop clear of the 14 m camera orbit.
    const outside = distanceOutside(x, z);
    const ridge = 11 + 5 * Math.sin(x * .35 + z * .35) + 3 * Math.cos(z * .43 - x * .27);
    p.setXYZ(i, x, pastureHeight(x, z) + ridge * smooth((outside - 12) / 17), z);
    const patch = .55 + .29 * Math.sin(.52 * x + .33 * z) + .16 * Math.sin(.61 * z - .47 * x);
    tint.copy(green).lerp(gold, patch).lerp(track, 1 - smooth((trail(x, z) - .82) / .72));
    tint.lerp(heather, smooth(outside / 24)).multiplyScalar(.94 + .085 * rand()).toArray(colors, i * 3);
  }
  mesh.setAttribute("color", new T.BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  return mesh;
}

type Placement = { x: number; y: number; z: number; size: number; yaw: number; pitch: number; scaleY: number };

export function buildPasture(farm: T.Group, flowers: T.Group) {
  const group = new T.Group();
  group.name = "Sunset Bell Pasture";
  const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: .89, side: T.DoubleSide });
  const time = { value: 0 };
  const floor = new T.Mesh(hills(), matte);
  floor.receiveShadow = true;
  group.add(floor);
  const geometry = (model: T.Group, name: string) => {
    const part = model.getObjectByName(name);
    if (!(part instanceof T.Mesh)) throw new Error("Missing pasture model " + name);
    return part.geometry as T.BufferGeometry;
  };

  const plots = new Map<string, Placement[]>();
  function add(name: string, x: number, z: number, options: Partial<Omit<Placement, "x" | "z">> = {}) {
    const { y = pastureHeight(x, z), size = 1, yaw = 0, pitch = 0, scaleY = size } = options;
    if (!plots.has(name)) plots.set(name, []);
    plots.get(name)!.push({ x, y, z, size, yaw, pitch, scaleY });
  }
  add("Barn", barn.x, barn.z, { size: barn.scale });
  for (const side of [-1, 1]) add("Gatepost", side * 2.8, pastureGate.z, { scaleY: gatepostHeight / 4.5 });
  const rand = randomStream(51399);
  for (const { x, z, yaw } of rails) {
    const dx = 1.5 * Math.cos(yaw), dz = -1.5 * Math.sin(yaw);
    const slope = (pastureHeight(x + dx, z + dz) - pastureHeight(x - dx, z - dz)) / 3;
    add("Rail", x, z, { yaw, pitch: Math.atan(slope) });
  }
  for (const [x, z] of bales) add("Hay", x, z, { yaw: rand() * 2.2 - 1.1 });
  // Low clusters use the same leafy mesh and draw call as the windbreak.
  for (const [x, z] of [[-18, 18], [15, 18], [20, 11], [21, 5], [-23, -6], [-18, -13],
    [-13, -18], [20, -18], [21, -7], [-21, 12], [9.5, -30], [19, -31]]) {
    for (const side of [-1, 0, 1]) {
      const size = side ? .58 + rand() * .28 : 1;
      const u = x + side, v = z + rand() - .5;
      add("Poplar", u, v, { size, yaw: rand() * 6, scaleY: .19 * size, y: pastureHeight(u, v) - .29 * size });
    }
  }
  // Plant on actual vertices. The sparse outer mesh interpolates between peaks.
  const ground = floor.geometry.getAttribute("position");
  for (let i = 0; i < ground.count; i++) {
    const x = ground.getX(i), z = ground.getZ(i), margin = distanceOutside(x, z);
    if (margin < 12 || margin > 26 || rand() > .055) continue;
    if (z > 25 && Math.abs(x) < 7) continue;
    if (z < barn.z && Math.abs(x - barn.x) < 5 && z > barn.z - 6) continue;
    const size = margin < 16 ? .6 : .67 + rand() * .83;
    add("Poplar", x, z, { size, yaw: rand() * 6, y: ground.getY(i) });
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
    items.forEach(({ x, y, z, size, yaw, pitch, scaleY }, i) => {
      matrix.position.set(x, y, z);
      matrix.rotation.set(0, yaw, pitch, "YXZ");
      matrix.scale.set(size, scaleY, size);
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
    },
    dispose() {
      flora.dispose();
      for (const mesh of batches) mesh.dispose();
      for (const resource of [floor.geometry, matte]) resource.dispose();
    },
  };
}
