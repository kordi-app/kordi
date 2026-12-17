import * as T from "three";
import { oakBark } from "../island/nature-scene";
import { quality } from "../quality";
import { flowerPetals, flowerStem, shrubSprigs } from "../island/ground-plants";
import { hash } from "../../engine/island";
import { bankHeight, bridgeTop, creekZ, villageTrees } from "../../engine/yeoul";

const tau = Math.PI * 2;
const paint = (hex: string) => new T.Color(hex);
const meadows = [paint("#67995a"), paint("#b6ca66"), paint("#88b458")];
const trail = paint("#deb87c"),
  verge = paint("#939652"),
  silt = paint("#998678");
const paths = [
  [0, 24, 0, 0, 1.65],
  [0, 0, 4, -18, 1.47],
  [0, 0, 10, -0.65, 1.45],
  [0, 0, -12, 0.05, 1.32],
  [0, 3, -8, 7.26, 0.91],
  [-12, 0.3, -16.7, -2, 0.86],
  [-16.7, -2, -16.5, -9.9, 0.9],
  [-16.5, -9.9, -12, -11, 0.86],
  [-12, -11, 2.1, -9.8, 0.86],
  [2.1, -9.8, 10, -8.1, 0.88],
  [10, -8.1, 16.2, -5, 0.89],
  [16.2, -5, 16.85, 1.9, 0.89],
  [16.85, 1.9, 10, -0.65, 0.82],
].map(([ax, az, bx, bz, r]) => {
  const dx = bx - ax,
    dz = bz - az,
    scale = 1 / (dx * dx + dz * dz);
  return (x: number, z: number) => {
    const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) * scale, 0, 1);
    return Math.hypot(x - ax - dx * t, z - az - dz * t) - r;
  };
});
const pathEdge = (x: number, z: number) => {
  let distance = Math.hypot(x, z) - 4.32;
  for (const segment of paths) distance = Math.min(distance, segment(x, z));
  return distance + 0.13 * Math.sin(x * 2 + z) + 0.087 * Math.sin(3 * z - x);
};

function hill(x: number, z: number) {
  const far = T.MathUtils.smoothstep(Math.max(Math.abs(x) - 20, Math.abs(z) - 23), 0, 16);
  return (
    bankHeight(x, z) + far * (4.2 + 2 * Math.sin(x * 0.34 + z * 0.18) + 2 * Math.sin(z * 0.4) + Math.cos(x * 0.7))
  );
}

function meadow() {
  const cells = quality.tier === "minimal" ? 124 : 164;
  const g = new T.PlaneGeometry(76, 76, cells, cells).rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position"),
    colors = [],
    color = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const y = hill(x, z),
      edge = pathEdge(x, z);
    const t = 0.48 + 0.2 * Math.sin(x * 0.47 + Math.sin(z)) + 0.17 * Math.cos(z * 0.68 + x * 0.5) + hash(i, 8) * 0.15;
    color
      .copy(meadows[0])
      .lerp(meadows[1], t)
      .lerp(meadows[2], 0.35 + 0.24 * Math.sin(x * 1.6 + z * 0.2));
    color.lerp(verge, 1 - T.MathUtils.smoothstep(edge, -0.5, 0.72));
    color.lerp(trail, 1 - T.MathUtils.smoothstep(edge + hash(i, 17) * 0.32, -0.17, 0.32));
    color.lerp(silt, 1 - T.MathUtils.smoothstep(Math.abs(z - creekZ(x)), 2.15, 3.2));
    let occlusion = 1;
    for (const [tx, tz, size] of villageTrees) {
      occlusion = Math.min(
        occlusion,
        0.53 + 0.47 * T.MathUtils.smoothstep((tx - x) ** 2 + (tz - z) ** 2, 0, 6 * size),
      );
    }
    color.multiplyScalar(occlusion * (0.91 + 0.16 * hash(i, 9)));
    colors.push(color.r, color.g, color.b);
    pos.setY(i, y - 0.018);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** One draw per reusable shape. The village is static apart from water, light and the mill. */
type Instance = [number, number, number, number, number, number, number, string];
export function batch(geometry: T.BufferGeometry, items: Instance[], vertexColors = false) {
  const material = new T.MeshStandardMaterial({
    roughness: 0.91,
    vertexColors,
    side: vertexColors ? T.DoubleSide : T.FrontSide,
  });
  const mesh = new T.InstancedMesh(geometry, material, items.length);
  const matrix = new T.Object3D(),
    color = new T.Color();
  items.forEach(([x, y, z, sx, sy, sz, angle, hex], i) => {
    matrix.position.set(x, y, z);
    matrix.rotation.y = angle;
    matrix.scale.set(sx, sy, sz);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    mesh.setColorAt(i, color.set(hex));
  });
  mesh.receiveShadow = true;
  return mesh;
}

export function landscape() {
  const group = new T.Group();
  const floor = new T.Mesh(meadow(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  floor.receiveShadow = true;
  group.add(floor);
  const stones: Instance[] = [],
    blades: Instance[] = [],
    petals: Instance[] = [],
    shrubs: Instance[] = [],
    paving: Instance[] = [];
  const reeds: Instance[] = [];
  const palette = ["#d3bd98", "#d6bf9f", "#caaf8e", "#b79b80", "#e5ceb0"];
  // The village square is paved in concentric courses around a small brass wheel.
  for (let i = 0; i < 9; i++) {
    const r = 0.25 + i * 0.47,
      n = 4 + i * 4;
    for (let j = 0; j < n; j++) {
      const a = ((j + (i % 2) * 0.5) * tau) / n;
      const col = i === 8 || i === 2 ? "#99745a" : palette[(hash(j, 101 + i) * 5) | 0];
      paving.push([Math.sin(a) * r, 0.005, Math.cos(a) * r, ((r * tau) / n) * 0.95, 0.066, 0.45, a, col]);
    }
  }
  for (let j = 0; j < 18; j++) {
    const z = 5.7 + j * 0.389;
    for (let i = 0; i < 5; i++) {
      paving.push([
        (i - 2) * 0.743,
        bridgeTop(z) - 0.077,
        z,
        0.735,
        0.16,
        0.382,
        0,
        palette[(hash(i, j + 9) * 5) | 0],
      ]);
    }
  }
  for (let i = 0; i < 780; i++) {
    const x = hash(i, 37) * 40 - 20,
      z = hash(i, 52) * 44 - 22;
    if (pathEdge(x, z) > 0.12 || Math.hypot(x, z) < 4.34 || Math.abs(z - creekZ(x)) < 3.8) continue;
    const size = 0.05 + hash(i, 66) * 0.25;
    stones.push([x, hill(x, z) - 0.02, z, size, 0.028 + 0.1 * size, 0.7 * size, i, palette[i % 5]]);
  }
  for (let i = 0; i < 490; i++) {
    const x = hash(i, 89) * 52 - 26;
    if (Math.abs(x) < 2) continue;
    const r = 0.09 + 0.4 * hash(i, 10) ** 2,
      z = creekZ(x) + (i % 2 ? 1 : -1) * (2.33 + hash(i, 97) * 0.67);
    stones.push([
      x,
      hill(x, z) - 0.06,
      z,
      r,
      0.65 * r,
      r * 0.86,
      i,
      ["#a69485", "#9b887b", "#76777a", "#b3a599"][i % 4],
    ]);
  }
  for (let i = 0; i < 220; i++) {
    const x = hash(i, 317) * 43 - 21.5;
    if (Math.abs(x) < 2.5 || (x < -4 && x > -11 && i % 2)) continue;
    const z = creekZ(x) + (i % 2 ? -1 : 1) * (2.59 + hash(i, 172) * 0.39);
    const h = hash(i, 76) * 0.49 + 0.28;
    reeds.push([x, hill(x, z) - 0.18, z, h * 0.87, h * 1.39, h * 0.84, i, "#a4b75d"]);
  }
  for (let i = 0; i < (quality.tier === "minimal" ? 2450 : 4700); i++) {
    const x = hash(i, 1) * 50 - 25,
      z = hash(i, 2) * 50 - 25,
      y = hill(x, z);
    if (pathEdge(x, z) < 0.47 || Math.abs(z - creekZ(x)) < 2.99 || y < 0) continue;
    const h = hash(i, 9) * 0.21 + 0.12;
    blades.push([x, y - 0.048, z, h, h, h, i, ["#91b549", "#6a984a", "#acc855", "#83a346"][i % 4]]);
    if (Math.sin(x * 1.2 + Math.sin(z)) * Math.cos(z * 1.6) > 0.37) {
      const col = ["#ffb739", "#ffc4d8", "#fff8cf", "#fff9dd", "#b998ed"][i % 5];
      const r = 0.42 + hash(i, 88) * 0.52;
      petals.push([x, y - 0.03, z, r, r, r, i, col]);
    }
    if (hash(i, 21) < 0.06 && pathEdge(x, z) > 1.2 && Math.abs(x) > 5) {
      shrubs.push([x, y - 0.09, z, h * 4.1, h * 3.91, h * 4.15, i, ["#698d39", "#659654", "#588854"][i % 3]]);
    }
  }
  // Two intersecting fans with bent tips and a darker base.
  const grass = new T.BufferGeometry(),
    verts: number[] = [],
    cols: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a);
    verts.push(-0.21 * c, 0, -0.21 * s, 0.21 * c, 0, 0.21 * s, s * 0.49, i % 2 ? 0.83 : 1, -c * 0.49);
    cols.push(0.45, 0.53, 0.24, 0.61, 0.72, 0.41, 1.34, 1.32, 1.08);
  }
  grass.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  grass.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
  grass.computeVertexNormals();
  const stems: Instance[] = petals.map(([x, y, z, sx, sy, sz, a]) => [x, y, z, sx, sy, sz, a, "#ffffff"]);
  group.add(
    batch(grass, blades.concat(reeds), true),
    batch(flowerPetals(), petals, true),
    batch(flowerStem(), stems, true),
    batch(new T.IcosahedronGeometry(1, quality.tier === "minimal" ? 0 : 1), stones),
    batch(shrubSprigs(false), shrubs, true),
    batch(new T.BoxGeometry(), paving),
  );
  return {
    group,
    dispose() {
      group.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    },
  };
}

export function forest(bark: T.BufferGeometry, canopy: T.BufferGeometry, full: T.BufferGeometry) {
  const trees: Instance[] = [],
    crowns: Instance[] = [];
  function tree(x: number, z: number, s: number, i: number) {
    const y = hill(x, z) - 0.14;
    trees.push([x, y, z, s, s, s, i * 2.4, "#84603f"]);
    const color = i === 0 ? "#f4adba" : ["#609451", "#79ab58", "#597e53", "#96b554", "#497b50"][i % 5];
    crowns.push([x, y, z, s, s, s, i * 2.4, color]);
  }
  villageTrees.forEach(([x, z, s], i) => tree(x, z, s, i));
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      r = 27 + hash(i, 66) * 5;
    if (Math.abs(4 - r * Math.sin(a)) < 6 && Math.cos(a) < 0) continue;
    if (Math.abs(r * Math.sin(a)) < 12 && Math.cos(a) > 0) continue;
    tree(r * Math.sin(a), r * Math.cos(a), 1.07 + hash(i, 44) * 0.44, i + 20);
  }
  // Never submit the entire distant ring to the sun. Reserve the detailed crowns for the square.
  const lowBark = oakBark();
  const group = new T.Group(),
    near = quality.tier === "high" ? 4 : 0;
  const batches = [
    batch(quality.tier === "minimal" ? lowBark : bark, trees.slice(0, villageTrees.length), true),
    batch(canopy, crowns.slice(near, villageTrees.length), true),
  ];
  if (near) batches.push(batch(full, crowns.slice(0, near), true));
  for (const b of batches) b.castShadow = true;
  for (let i = villageTrees.length; i < trees.length; i += 6) {
    batches.push(batch(lowBark, trees.slice(i, i + 6), true), batch(canopy, crowns.slice(i, i + 6), true));
  }
  group.add(...batches);
  return {
    group,
    dispose() {
      lowBark.dispose();
      for (const mesh of batches) {
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}
