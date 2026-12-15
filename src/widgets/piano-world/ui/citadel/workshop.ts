import * as THREE from "three";
import { lamplight } from "./lamplight";
import { weathered } from "./weathering";

// Cut the part of a room between the camera and the player. A small hole around
// the avatar would obscure the rest of the room when looking through a ceiling.
function cutaway(mat: THREE.MeshStandardMaterial, player: THREE.Vector3) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + ":keep";
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uWalker = { value: player };
    shader.vertexShader =
      "uniform vec3 uWalker; varying vec3 vSection;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      #include <project_vertex>
      vec3 rel=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz-uWalker;
      vec2 front=normalize(cameraPosition.xz-uWalker.xz);
      vSection=vec3(dot(rel.xz,front),rel.y,dot(rel.xz,vec2(-front.y,front.x)));
    `,
      );
    shader.fragmentShader =
      "varying vec3 vSection;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `
      #include <clipping_planes_fragment>
      float ahead=vSection.x;
      float rise=vSection.y;
      float side=abs(vSection.z);
      if(rise>.18 && ahead>-.10 && rise>.08*ahead && side<1.35+ahead*.95 && (rise>1.1 || ahead<1.5 || side<1.1)) discard;
      if(rise>2.5 && ahead>-min(4.,rise*.67) && side<5.5 && rise<14.) discard;
    `,
      );
  };
  return mat;
}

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

type Form = "stone" | "drum" | "box" | "post" | "spire" | "rock" | "glow" | "band" | "spire4";
type Stamp = { matrix: THREE.Matrix4; color: string };

const shapes = () => ({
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
  build(player: THREE.Vector3, patina?: THREE.Texture) {
    const g = shapes();
    const plain = cutaway(
      patina ? weathered(patina, false) : new THREE.MeshStandardMaterial({ roughness: 0.79, flatShading: true }),
      player,
    );
    const ashlar = patina && cutaway(weathered(patina, true), player);
    const glow = cutaway(new THREE.MeshStandardMaterial({ emissive: "#ff8f20", emissiveIntensity: 0.83 }), player);
    const group = new THREE.Group();
    const lamps: THREE.Matrix4[] = [];
    for (const { kind, parts } of this.stamps.values()) {
      const mesh = new THREE.InstancedMesh(
        g[kind],
        ashlar && (kind === "stone" || kind === "drum") ? ashlar : kind === "glow" ? glow : plain,
        parts.length,
      );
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
        plain.dispose();
        glow.dispose();
        halos?.dispose();
      },
    };
  }
}
