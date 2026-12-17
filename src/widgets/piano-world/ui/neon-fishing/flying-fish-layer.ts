import * as THREE from "three";
import { SEA } from "../../engine/water";
import { seaSurfaceAt } from "../island/sea-surface";
import { FishSculpt } from "./models/sculpt";
import { flyingfish } from "./models/south-pelagic";
import type { Glide } from "./flying-fish";

/** All airborne members share one mesh. Local +X runs from the tail to the nose. */
export function createGliders() {
  const sculpt = new FishSculpt();
  flyingfish(sculpt);
  const geometry = sculpt.finish();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .38, metalness: .08, side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, 24);
  mesh.name = "gliding-flying-fish";
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose = new THREE.Object3D();

  function draw(glide: Glide, x: number, z: number, heading: number, length: number, time: number) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const t = (time - glide.start) / glide.duration;
    const rise = 4 * glide.height * t * (1 - t);
    const pitch = Math.atan2(4 * glide.height * (1 - 2 * t), Math.hypot(glide.dx, glide.dz));
    // The body crosses the wave at both ends, so the fins emerge and submerge last.
    pose.position.set(x, SEA.level + seaSurfaceAt(x, z, time) + rise - .16, z);
    pose.rotation.set(.15 * Math.sin(2 * Math.PI * t), heading - Math.PI / 2, pitch * .68, "YZX");
    pose.scale.setScalar(length / 1.9);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }

  return { mesh, draw, dispose() { mesh.dispose(); geometry.dispose(); material.dispose(); } };
}
