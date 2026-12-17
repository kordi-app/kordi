import * as THREE from "three";
import { COLLECTION_BY_SITE, type Fish, type NorthFish, type StreamFish } from "../../../lib/fishing-catalog";
import { buildNorthFish } from "./north";
import { buildStreamFish } from "./stream";
import { buildSouthFish } from "./south";
import { loadBlenderFish } from "./blender-fish";

const inNorth = (id: Fish): id is NorthFish => (COLLECTION_BY_SITE.north as readonly Fish[]).includes(id);

const inStream = (id: Fish): id is StreamFish => (COLLECTION_BY_SITE.stream as readonly Fish[]).includes(id);

/** The separately sculpted and rigged giant catches also carry blended normals. */
export const GIANT_CATCH_MODELS: ReadonlySet<Fish> = new Set(["hammerhead", "mantaRay", "whaleShark"]);

export function buildFishModel(id: Fish) {
  const g = inStream(id) ? buildStreamFish(id) : inNorth(id) ? buildNorthFish(id) : buildSouthFish(id);
  g.center();
  return g;
}

const HOME_YAW = 0.17;
const HOME_PITCH = 0.16;

// Views of flattened species expose their dorsal anatomy. Stingray and flyingfish also bank in the world.
const homeAngles: Partial<Record<Fish, readonly [yaw: number, pitch: number]>> = {
  crayfish: [0.04, 1],
  stingray: [0.33, 0.62],
  mantaRay: [1.04, 0.98],
  flyingfish: [0.24, 0.46],
  seaRobin: [0.22, 0.51],
  hammerhead: [0.34, 0.72],
  whaleShark: [0.25, 0.36],
  pufferfish: [0.36, 0.17],
};

/** Shared framing for the live sculpt and its lightweight poster/fallback. */
export class SpecimenStudio {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 25);
  private material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.47,
    metalness: 0.06,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
  });
  private model?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private width = 320;
  private height = 170;
  private yaw = HOME_YAW;
  private pitch = HOME_PITCH;
  private selection = 0;

  constructor(canvas: HTMLCanvasElement, preserveDrawingBuffer = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.add(new THREE.HemisphereLight(0xf8faf4, 0x8ca3af, 1.05));
    const key = new THREE.DirectionalLight(0xfff2dc, 2.55);
    key.position.set(3, 4, 5);
    const fill = new THREE.DirectionalLight(0xd8edf7, 0.75);
    fill.position.set(-4, 0.7, 4);
    const rim = new THREE.DirectionalLight(0x9cd9e4, 1.65);
    rim.position.set(-3, 3, -4);
    this.scene.add(key, fill, rim);
  }

  resize(width: number, height: number, density = 1) {
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(density);
    this.renderer.setSize(width, height, false);
    this.draw();
  }

  show(fish: Fish, modelUrl?: string) {
    const selection = ++this.selection;
    [this.yaw, this.pitch] = homeAngles[fish] ?? [HOME_YAW, HOME_PITCH];
    this.replace(buildFishModel(fish));
    void loadBlenderFish(fish, modelUrl).then((asset) => {
      if (asset && selection === this.selection) this.replace(asset.geometry.clone());
    });
  }

  private replace(geometry: THREE.BufferGeometry) {
    if (this.model) {
      this.scene.remove(this.model);
      this.model.geometry.dispose();
    }
    this.model = new THREE.Mesh(geometry, this.material);
    this.scene.add(this.model);
    this.draw();
  }

  turn(horizontal: number, vertical = 0) {
    this.yaw += horizontal;
    this.pitch = THREE.MathUtils.clamp(this.pitch + vertical, -1.22, 1.22);
    this.draw();
  }

  private draw() {
    if (!this.model) return;
    const aspect = this.width / this.height;
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    const sp = Math.sin(this.pitch),
      cp = Math.cos(this.pitch);
    // Fit the projected silhouette, including swept wings and curved tails, around its actual screen center.
    const points = this.model.geometry.getAttribute("position");
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        y = points.getY(i),
        z = points.getZ(i);
      const horizontal = cy * x - sy * z;
      const vertical = cp * y - sp * (sy * x + cy * z);
      left = Math.min(left, horizontal);
      right = Math.max(right, horizontal);
      bottom = Math.min(bottom, vertical);
      top = Math.max(top, vertical);
    }
    const halfHeight = Math.max(top - bottom, (right - left) / aspect) * 0.56;
    const centerX = (right + left) / 2,
      centerY = (top + bottom) / 2;
    this.camera.top = centerY + halfHeight;
    this.camera.bottom = centerY - halfHeight;
    this.camera.right = centerX + halfHeight * aspect;
    this.camera.left = centerX - halfHeight * aspect;
    this.camera.position.set(sy * cp * 6, sp * 6, cy * cp * 6);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.selection++;
    this.model?.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
