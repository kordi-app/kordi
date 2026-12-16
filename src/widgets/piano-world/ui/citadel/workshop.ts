import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { leafSpray } from "./foliage";
import { lamplight } from "./lamplight";
import { weathered } from "./weathering";
import { keepSurface } from "./visibility";

export type Point = [number, number, number];
export const limestone = "#97988d",
  ivory = "#bbb59f",
  stone = "#626a6d",
  deep = "#32393a";
export const copper = "#90683e",
  brass = "#bd9149",
  timber = "#4f4135",
  oak = "#786046",
  iron = "#2c2e29";
export const slate = "#39494d",
  verdigris = "#5e7870",
  charcoal = "#2c363e",
  madder = "#763d32";
export const green = "#6a6e38",
  leaf = "#b39742";
export const tau = Math.PI * 2;
export const rand = (n: number) => {
  const t = Math.sin(n * 43.721 + 1.32) * 14367;
  return t - Math.floor(t);
};

type Form =
  "branch" | "leaves" | "roof" | "stone" | "drum" | "box" | "post" | "spire" | "rock" | "glow" | "band" | "spire4";
type Stamp = { matrix: THREE.Matrix4; color: string };

// All bays share this single mesh. Pitch around X so the boards run the
// width of the room and the rise matches the walkable roof in the terrain.
export function galleryRoof() {
  const pieces: THREE.BoxGeometry[] = [];
  function board(w: number, h: number, d: number, y: number, z: number, pitch: number, color: string) {
    const part = new THREE.BoxGeometry(w, h, d).rotateX(pitch).translate(0, y, z);
    const colors = new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    part.setAttribute("color", colors);
    pieces.push(part);
  }
  board(6, 0.25, 6.37, 4.555, 0, 0, timber);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      board(6, 0.2, 0.75, 5.77 - 0.28 * j, side * (0.4 + j * 0.68), side * Math.atan2(0.28, 0.68),
        j % 2 ? charcoal : slate);
    }
  }
  board(6, 0.21, 0.44, 5.99, 0, 0, copper);
  return mergeGeometries(pieces);
}

const shapes = () => ({
  leaves: leafSpray(),
  branch: new THREE.CylinderGeometry(0.55, 1, 1, 7),
  drum: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  stone: new THREE.BoxGeometry(),
  box: new THREE.BoxGeometry(),
  post: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  spire: new THREE.CylinderGeometry(0.045, 0.5, 1, 12),
  rock: new THREE.DodecahedronGeometry(0.5),
  glow: new THREE.BoxGeometry(),
  band: new THREE.CylinderGeometry(0.5, 0.45, 1, 12),
  spire4: new THREE.CylinderGeometry(0.02, 0.707, 1, 4).rotateY(Math.PI / 4),
});

export class Workshop {
  private stamps = new Map<string, { kind: Form; parts: Stamp[] }>();
  private up = new THREE.Vector3(0, 1, 0);
  stamp(kind: Form, p: Point, size: Point, color: string, rotation: THREE.Quaternion = new THREE.Quaternion()) {
    const name = kind + "-" + Math.floor((p[0] + 20) / 48) + "-" + Math.floor((p[2] + 24) / 48);
    const batch = this.stamps.get(name) ?? { kind, parts: [] };
    batch.parts.push({
      matrix: new THREE.Matrix4().compose(new THREE.Vector3(...p), rotation, new THREE.Vector3(...size)),
      color,
    });
    this.stamps.set(name, batch);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    yaw = 0,
    tilt = 0,
    kind: Form = "box",
  ) {
    this.stamp(
      kind,
      [x, y, z],
      [w, h, d],
      color,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, "YXZ")),
    );
  }
  stone(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    this.stamp("stone", [x, y, z], [w, h, d], color);
  }
  post(x: number, y: number, z: number, r: number, h: number, color: string, kind: Form = "post") {
    this.stamp(kind, [x, y, z], [r * 2, h, r * 2], color);
  }
  spray(x: number, y: number, z: number, size: number, color: string, yaw: number, tilt = 0) {
    this.stamp(
      "leaves",
      [x, y, z],
      [size, size, size * 0.87],
      color,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, "YXZ")),
    );
  }
  branch(a: Point, b: Point, radius: number, color: string) {
    const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    this.stamp(
      "branch",
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [radius, delta.length() + radius * 0.5, radius],
      color,
      new THREE.Quaternion().setFromUnitVectors(this.up, delta.normalize()),
    );
  }
  beam(a: Point, b: Point, w: number, color: string, depth = w) {
    const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const h = delta.length();
    this.stamp(
      "box",
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [w, h, depth],
      color,
      new THREE.Quaternion().setFromUnitVectors(this.up, delta.normalize()),
    );
  }
  build(patina?: THREE.Texture, player = new THREE.Vector3()) {
    const g = shapes();
    const plain = keepSurface(player,
      patina ? weathered(patina, false) : new THREE.MeshStandardMaterial({ roughness: 0.79, flatShading: true }),
    );
    const ashlar = patina && keepSurface(player, weathered(patina, true));
    const roof = patina && galleryRoof();
    const tiles = patina && keepSurface(player, weathered(patina, false));
    if (tiles) tiles.vertexColors = true;
    const foliage = keepSurface(player,
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        vertexColors: true,
        roughness: 1,
        flatShading: true,
      }),
    );
    const glow = keepSurface(player, new THREE.MeshStandardMaterial({ emissive: "#ff8f20", emissiveIntensity: 0.83 }));
    const group = new THREE.Group();
    const lamps: THREE.Matrix4[] = [];
    for (const { kind, parts } of this.stamps.values()) {
      const geometry = kind === "roof" ? roof : g[kind];
      let material: THREE.MeshStandardMaterial | undefined = plain;
      if (kind === "leaves") material = foliage;
      else if (kind === "roof") material = tiles;
      else if (kind === "stone" || kind === "drum") material = ashlar ?? plain;
      else if (kind === "glow") material = glow;
      if (!geometry || !material) throw new Error("Missing surface for " + kind);
      const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (kind === "glow") lamps.push(matrix);
        mesh.setColorAt(i, new THREE.Color(color));
      });
      mesh.castShadow = kind !== "glow";
      mesh.receiveShadow = mesh.castShadow;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    const halos = lamps.length ? lamplight(lamps, player) : null;
    if (halos) group.add(halos.mesh);
    this.stamps.clear();
    return {
      group,
      dispose() {
        group.children.forEach((child) => (child as THREE.InstancedMesh).dispose());
        Object.values(g).forEach((shape) => shape.dispose());
        ashlar?.dispose();
        tiles?.dispose();
        roof?.dispose();
        plain.dispose();
        foliage.dispose();
        glow.dispose();
        halos?.dispose();
      },
    };
  }
}
