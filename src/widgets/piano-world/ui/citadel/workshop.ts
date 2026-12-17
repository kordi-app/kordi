import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { archStones, cask, compassRose, planter, spool } from "./craft";
import { leafSpray, limb } from "./foliage";
import { lamplight } from "./lamplight";
import { wornRock } from "../worn-rock";
import { seaRock, weathered } from "./weathering";
import { rigging, sailcloth } from "./sailcloth";
import { intersectsScenery } from "../frame/scenery";
import { softenShadows } from "./visibility";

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

type Form = keyof typeof shapes | "roof";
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

const shapes = {
  cask, spool,
  hanging: () => sailcloth("hanging"),
  sail: () => sailcloth("sail"),
  foresail: () => sailcloth("sail", false, "fore"),
  aftsail: () => sailcloth("sail", false, "aft"),
  pennant: () => sailcloth("pennant"),
  awning: () => sailcloth("awning"),
  leaves: () => leafSpray(),
  fallen: () => leafSpray("fallen"),
  compass: () => compassRose(),
  planter: () => planter(),
  branch: limb,
  twig: () => new THREE.CylinderGeometry(.55, 1, 1, 6),
  arch: archStones,
  stringcourse: () => new THREE.CylinderGeometry(.5, .46, 1, 28, 1, true),
  drum: () => new THREE.CylinderGeometry(.5, .5, 1, 36),
  cornice: () => new THREE.CylinderGeometry(.5, .5, 1, 28),
  stone: () => new THREE.BoxGeometry(),
  box: () => new THREE.BoxGeometry(),
  post: () => new THREE.CylinderGeometry(.5, .5, 1, 12),
  spire: () => new THREE.CylinderGeometry(.045, .5, 1, 36, 1, true),
  stack: () => wornRock(13, 16, true),
  rock: () => wornRock(7, 11),
  glow: () => new THREE.BoxGeometry(),
  band: () => new THREE.CylinderGeometry(.5, .45, 1, 36),
  spire4: () => new THREE.CylinderGeometry(.02, .707, 1, 4).rotateY(Math.PI / 4),
};

const distant: Partial<Record<Form, () => THREE.BufferGeometry>> = {
  cask: () => cask(10),
  spool: () => spool(12),
  hanging: () => sailcloth("hanging", true),
  sail: () => sailcloth("sail", true),
  foresail: () => sailcloth("sail", true, "fore"),
  aftsail: () => sailcloth("sail", true, "aft"),
  awning: () => sailcloth("awning", true),
  leaves: () => leafSpray("distant"),
  branch: shapes.twig,
  twig: () => new THREE.CylinderGeometry(.55, 1, 1, 5, 1, true),
  post: () => new THREE.CylinderGeometry(.5, .5, 1, 8),
  arch: () => archStones(1),
  cornice: () => new THREE.CylinderGeometry(.5, .5, 1, 16),
  stringcourse: () => new THREE.CylinderGeometry(.5, .46, 1, 16, 1, true),
  spire: () => new THREE.CylinderGeometry(.045, .5, 1, 16, 1, true),
  stack: () => wornRock(13, 12, true),
  rock: () => wornRock(7, 7),
  compass: () => compassRose(32),
  planter: () => planter(16),
};

function batchName(kind: Form, [x, y, z]: Point) {
  // Small, sparse details cost more to submit by district than to draw together.
  if (kind === "glow" || kind === "spire4" || kind === "band" || kind === "pennant") return kind;
  if (kind === "stack" || kind === "rock") {
    // Keep neighbouring rocks in the same slice of the coast.
    return [kind, Math.floor(Math.atan2(z, x) * 8 / tau)].join("/");
  }
  if (kind === "leaves" || kind === "planter" || kind === "branch" || kind === "twig") {
    // Separate the upper gardens from ivy in the same courtyard below.
    return [kind, Math.floor(x / 32), Math.floor(y / 24), Math.floor(z / 32)].join("/");
  }
  // Roof details and lower galleries can leave the frame independently.
  return [kind, Math.floor((x + 20) / 48), Math.floor((z + 24) / 48), kind === "box" && y > 28].join("/");
}

// Keep LOD distances tied to the original near model. Both detail levels
// and the full travel of a sail must fit inside the visibility bounds.
function setBatchBounds(mesh: THREE.InstancedMesh, far: THREE.BufferGeometry | null) {
  mesh.computeBoundingBox();
  const nearBounds = mesh.boundingBox!;
  const wind = mesh.geometry.getAttribute("wind");
  if (far || wind) {
    const local = mesh.geometry.boundingBox!.clone();
    if (far) {
      if (!far.boundingBox) far.computeBoundingBox();
      local.union(far.boundingBox!);
    }
    if (wind) {
      // The rigging shader displaces the cloth before instance scale and rotation.
      let amplitude = 0;
      for (let i = 0; i < wind.count; i++) amplitude = Math.max(amplitude, wind.getY(i));
      local.expandByVector(new THREE.Vector3(0, .115 * amplitude, 1.28 * amplitude));
    }
    const box = new THREE.Box3(), matrix = new THREE.Matrix4();
    mesh.boundingBox = new THREE.Box3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      mesh.boundingBox.union(box.copy(local).applyMatrix4(matrix));
    }
  }
  mesh.boundingSphere = mesh.boundingBox!.getBoundingSphere(new THREE.Sphere());
  return nearBounds;
}

export class Workshop {
  private stamps = new Map<string, { kind: Form; parts: Stamp[] }>();
  private up = new THREE.Vector3(0, 1, 0);
  stamp(kind: Form, p: Point, size: Point, color: string, rotation: THREE.Quaternion = new THREE.Quaternion()) {
    const name = batchName(kind, p);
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
    this.stamp(kind === "post" && r > .38 ? "cornice" : kind, [x, y, z], [r * 2, h, r * 2], color);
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
      radius < .11 ? "twig" : "branch",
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
  build(patina?: THREE.Texture) {
    // Only allocate shapes used by this workshop (the waterwheel just uses boxes).
    const shapesInUse = new Map<() => THREE.BufferGeometry, THREE.BufferGeometry>();
    function shared(make: () => THREE.BufferGeometry) {
      const existing = shapesInUse.get(make);
      if (existing) return existing;
      const geometry = make();
      shapesInUse.set(make, geometry);
      return geometry;
    }
    const detail: { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry; nearBounds: THREE.Box3 }[] = [];
    const lastEye = new THREE.Vector3(Infinity, Infinity, Infinity);
    const plain = softenShadows(
      patina ? weathered(patina, false) : new THREE.MeshStandardMaterial({ roughness: 0.79, flatShading: true }),
    );
    const cliff = patina && softenShadows(seaRock(patina));
    const ashlar = patina && softenShadows(weathered(patina, true));
    const tiles = patina && softenShadows(weathered(patina, false));
    if (tiles) tiles.vertexColors = true;
    const bark = softenShadows(patina ? weathered(patina, false) : new THREE.MeshStandardMaterial({ roughness: .9 }));
    bark.flatShading = false;
    const inlay = softenShadows(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67, metalness: .17 }));
    const foliage = softenShadows(
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        vertexColors: true,
        roughness: 1,
      }),
    );
    const glow = softenShadows(new THREE.MeshStandardMaterial({ emissive: "#ff8f20", emissiveIntensity: 0.83 }));
    const group = new THREE.Group();
    const lamps: THREE.Matrix4[] = [];
    let cloth: ReturnType<typeof rigging> | undefined;
    for (const { kind, parts } of this.stamps.values()) {
      const geometry = shared(kind === "roof" ? galleryRoof : shapes[kind]);
      let material: THREE.MeshStandardMaterial | undefined = plain;
      if (geometry.hasAttribute("wind")) material = (cloth ??= rigging()).material;
      else if (kind === "stack" || kind === "rock") material = cliff ?? plain;
      else if (kind === "leaves" || kind === "fallen") material = foliage;
      else if (kind === "stringcourse" || kind === "branch" || kind === "twig" || kind === "cornice" || kind === "spire" ||
        kind === "band" || kind === "post") material = bark;
      else if (kind === "compass" || kind === "planter" || kind === "spool" || kind === "cask") material = inlay;
      else if (kind === "roof" || kind === "arch") material = tiles ?? inlay;
      else if (kind === "stone" || kind === "drum") material = ashlar ?? plain;
      else if (kind === "glow") material = glow;
      if (!material) throw new Error("Missing surface for " + kind);
      const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
      if (cloth && material === cloth.material) mesh.customDepthMaterial = cloth.depth;
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (kind === "glow") lamps.push(matrix);
        mesh.setColorAt(i, new THREE.Color(color));
      });
      mesh.receiveShadow = kind !== "glow";
      mesh.castShadow = mesh.receiveShadow && kind !== "compass" && kind !== "fallen" && kind !== "twig" &&
        kind !== "stringcourse" && kind !== "cornice" && kind !== "rock";
      const coarse = distant[kind];
      const far = coarse ? shared(coarse) : null;
      const nearBounds = setBatchBounds(mesh, far);
      if (far) detail.push({ mesh, near: geometry, far, nearBounds });
      mesh.intersectsFrustum = intersectsScenery;
      group.add(mesh);
    }
    const halos = lamps.length ? lamplight(lamps) : null;
    if (halos) group.add(halos.mesh);
    this.stamps.clear();
    return {
      group,
      updateDetail(eye: THREE.Vector3, elapsedTime = 0) {
        if (cloth) cloth.time.value = elapsedTime;
        if (lastEye.distanceToSquared(eye) < .25) return;
        lastEye.copy(eye);
        for (const { mesh, near, far, nearBounds } of detail) {
          // Use the nearest edge of the entire batch. A dead band avoids
          // alternating levels when the camera settles near a threshold.
          const distance = mesh.geometry === near ? 20 : 17;
          mesh.geometry = nearBounds.distanceToPoint(eye) < distance ? near : far;
        }
      },
      dispose() {
        group.children.forEach((child) => (child as THREE.InstancedMesh).dispose());
        shapesInUse.forEach((shape) => shape.dispose());
        cliff?.dispose();
        ashlar?.dispose();
        tiles?.dispose();
        plain.dispose();
        foliage.dispose();
        bark.dispose();
        inlay.dispose();
        glow.dispose();
        cloth?.dispose();
        halos?.dispose();
      },
    };
  }
}
