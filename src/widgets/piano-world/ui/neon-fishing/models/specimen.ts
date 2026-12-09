import * as THREE from "three";
import { FISH_BY_SITE, type Fish, type NorthFish, type StreamFish } from "../../../lib/neon-fishing";
import { buildNorthFish } from "./north";
import { buildStreamFish } from "./stream";
import { buildSouthFish } from "./south";

const inNorth = (id: Fish): id is NorthFish => (FISH_BY_SITE.north as readonly Fish[]).includes(id);

const inStream = (id: Fish): id is StreamFish => (FISH_BY_SITE.stream as readonly Fish[]).includes(id);

export function buildFishModel(id: Fish) {
  const g = inStream(id) ? buildStreamFish(id) : inNorth(id) ? buildNorthFish(id) : buildSouthFish(id);
  g.center();
  return g;
}

const HOME_YAW = 0.17;
const HOME_PITCH = 0.16;

/** The interactive viewer and its lightweight thumbnails use exactly the same mesh, framing and lights. */
export class SpecimenStudio {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 25);
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.04 });
  private model?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private size = new THREE.Vector3();
  private width = 320;
  private height = 170;
  private yaw = HOME_YAW;
  private pitch = HOME_PITCH;

  constructor(canvas: HTMLCanvasElement, preserveDrawingBuffer = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer });
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(new THREE.HemisphereLight(0xfffaf1, 0x88b0c7, 1.7));
    const key = new THREE.DirectionalLight(0xfff3df, 2.05);
    key.position.set(3, 4, 5);
    const rim = new THREE.DirectionalLight(0xa2e2ee, 1.85);
    rim.position.set(-3, 3, -4);
    this.scene.add(key, rim);
  }

  resize(width: number, height: number, density = 1) {
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(density);
    this.renderer.setSize(width, height, false);
    this.draw();
  }

  show(fish: Fish) {
    if (this.model) {
      this.scene.remove(this.model);
      this.model.geometry.dispose();
    }
    const g = buildFishModel(fish);
    g.computeBoundingBox();
    g.boundingBox!.getSize(this.size);
    this.model = new THREE.Mesh(g, this.material);
    this.scene.add(this.model);
    // From above, the claws separate instead of overlapping in profile.
    this.yaw = fish === "crayfish" ? 0.04 : HOME_YAW;
    this.pitch = fish === "crayfish" ? 1 : HOME_PITCH;
    this.draw();
  }

  turn(horizontal: number, vertical = 0) {
    this.yaw += horizontal;
    this.pitch = THREE.MathUtils.clamp(this.pitch + vertical, -1.22, 1.22);
    this.draw();
  }

  private draw() {
    if (!this.model) return;
    const { x, y, z } = this.size;
    const aspect = this.width / this.height;
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    const sp = Math.sin(this.pitch),
      cp = Math.cos(this.pitch);
    // Keep the entire specimen visible when rotating a long bill or a wide set of wings.
    const projectedWidth = Math.abs(cy) * x + Math.abs(sy) * z;
    const projectedHeight = Math.abs(sp * sy) * x + cp * y + Math.abs(sp * cy) * z;
    const halfHeight = Math.max(projectedHeight, projectedWidth / aspect, Math.max(x, y, z) * 0.32) * 0.56;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.right = halfHeight * aspect;
    this.camera.left = -this.camera.right;
    this.camera.position.set(sy * cp * 6, sp * 6, cy * cp * 6);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.model?.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
