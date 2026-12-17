import {
  Box3, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Sphere, Vector2,
  type InstancedMesh, type Material, type Mesh, type Object3D, type Texture, type WebGLRenderer,
} from "three";
import { fitDistance } from "./scene-editor";
import { LIGHTS, RIG } from "./studio-lighting";

export const ANGLES = [
  { id: "front", yaw: 0, pitch: 8 },
  { id: "quarter", yaw: 34, pitch: 21 },
  { id: "side", yaw: 90, pitch: 8 },
  { id: "back", yaw: 180, pitch: 12 },
] as const;

export function modelStats(model: Object3D) {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  const shapes = new Set<string>();
  let triangles = 0, colored = 0, meshes = 0;
  model.traverseVisible((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const count = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0;
    const instances = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 1;
    triangles += Math.floor(count / 3) * instances;
    meshes++;
    if (mesh.geometry.hasAttribute("color")) colored++;
    for (const name of Object.keys(mesh.morphTargetDictionary ?? {})) shapes.add(name);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  }
  return { triangles, materials: materials.size, textures: textures.size, colored, meshes, shapes: [...shapes] };
}

type Labels = Record<typeof LIGHTS[number] | typeof ANGLES[number]["id"], string>;
export type ModelReview = {
  stats: ReturnType<typeof modelStats>;
  sheet: (name: string, labels: Labels) => Promise<Blob>;
};

export function reviewScene(model: Object3D, aspect: number, environment: Texture | null) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, aspect);
  const { center, radius } = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  if (!(radius > 0 && Number.isFinite(radius))) throw new Error("Invalid bounds");
  const distance = fitDistance(radius, camera.fov, camera.aspect);
  camera.near = radius / 100;
  camera.far = distance + radius * 2;
  camera.updateProjectionMatrix();
  // Clones share geometry, skin and material buffers with the source.
  const sky = new HemisphereLight(), key = new DirectionalLight(), rim = new DirectionalLight();
  key.position.set(3, 5, 4);
  rim.position.set(-3, 2, -4);
  scene.add(model.clone(), sky, key, rim);
  scene.environment = environment;
  return (gl: WebGLRenderer, light: typeof LIGHTS[number], yaw: number, pitch: number, transparent = false) => {
    const rig = RIG[light];
    scene.background = transparent ? null : new Color(rig.backdrop);
    scene.environmentIntensity = rig.environment;
    sky.color.set(rig.sky);
    sky.groundColor.set(rig.ground);
    sky.intensity = rig.hemi;
    key.color.set(rig.key);
    key.intensity = rig.strength;
    rim.color.set(rig.rim);
    rim.intensity = light === "night" ? 1.2 : 1.65;
    camera.position.setFromSphericalCoords(distance, (90 - pitch) * Math.PI / 180, yaw * Math.PI / 180).add(center);
    camera.lookAt(center);
    gl.render(scene, camera);
  };
}

/** Render isolated views in the existing GPU context. Keep the inspector camera, helpers and grid out of the export. */
export function reviewSheet(gl: WebGLRenderer, model: Object3D, environment: Texture | null, name: string, labels: Labels) {
  const width = 544, height = 420, left = 176, top = 152, gap = 8;
  const canvas = document.createElement("canvas");
  canvas.width = left + ANGLES.length * (width + gap) + 24;
  canvas.height = top + LIGHTS.length * (height + gap) + 24;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#171717";
  ctx.font = "600 36px system-ui";
  ctx.fillText(name, 32, 66, canvas.width - 64);
  ctx.font = "500 26px system-ui";
  ctx.textAlign = "center";
  ANGLES.forEach(({ id }, i) => ctx.fillText(labels[id], left + i * (width + gap) + width / 2, top - 22));

  const draw = reviewScene(model, width / height, environment);
  const size = gl.getSize(new Vector2()), ratio = gl.getPixelRatio();
  try {
    gl.setDrawingBufferSize(width, height, 1);
    LIGHTS.forEach((light, row) => {
      const y = top + row * (height + gap);
      ctx.fillText(labels[light], left / 2, y + height / 2);
      ANGLES.forEach(({ yaw, pitch }, column) => {
        draw(gl, light, yaw, pitch);
        ctx.drawImage(gl.domElement, left + column * (width + gap), y);
      });
    });
  } finally {
    gl.setDrawingBufferSize(size.x, size.y, ratio);
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("PNG export failed")), "image/png",
  ));
}

export function releaseModel(scene: Object3D) {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}
