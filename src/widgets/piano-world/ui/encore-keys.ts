import * as THREE from "three";
import { CASE_THICKNESS, PLATFORM_THICKNESS, type CourseId, type Platform } from "../engine/course";

/** Check the camera-to-face segment against the moving slabs, without allocating each frame. */
export function createKeySight() {
  const ray = new THREE.Ray();
  const box = new THREE.Box3();
  let cameraY = 0;
  return {
    aim(player: THREE.Vector3, eye: THREE.Vector3) {
      ray.origin.set(player.x, player.y + 1.1, player.z);
      ray.direction.subVectors(eye, ray.origin).normalize();
      cameraY = eye.y;
    },
    blockedBy(p: Platform, offset: THREE.Vector3) {
      const top = p.y + offset.y;
      const bottom = top - PLATFORM_THICKNESS - CASE_THICKNESS;
      // Never fade the landing underfoot or the next reachable jump.
      if (bottom <= ray.origin.y || bottom >= cameraY) return false;
      const x = p.x + offset.x, z = p.z + offset.z;
      const w = p.width / 2 + .24, d = p.depth / 2 + .24;
      box.min.set(x - w, bottom, z - d);
      box.max.set(x + w, top, z + d);
      return ray.intersectsBox(box);
    },
  };
}

export function fadeOverheadKey(group: THREE.Group, opacity: number) {
  const faded = opacity < 1;
  for (const child of group.children) {
    if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
      const material = child.material;
      material.opacity = opacity;
      if (material.transparent !== faded) {
        material.transparent = faded;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
    } else if (!(child instanceof THREE.LineSegments)) {
      // Hide the moving ornament locally. Its material is shared across the course.
      child.visible = opacity > .5;
    }
  }
}

/** Shared atlas: two enamel faces above a strip of dark lacquer with a metal inlay. */
export function keyAtlas(id: CourseId) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  for (const x of [0, 128]) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, 0, 128, 128);
    ctx.beginPath();
    ctx.roundRect(x + 10, 10, 108, 108, 9);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ceced6";
    ctx.stroke();
    for (const u of [20, 108]) for (const v of [20, 108]) {
      ctx.fillStyle = "#b4b1c1";
      ctx.fillRect(x + u - 2, v - 2, 4, 4);
    }
  }
  ctx.strokeStyle = "#854843";
  ctx.lineWidth = 5;
  ctx.stroke(new Path2D("M 168 0 L 194 41 L 178 69 L 208 88 L 197 127 M 178 69 L 154 65 L 128 92 M 194 41 L 211 45 L 233 19"));
  const [lacquer, trim] = {
    clouds: ["#426590", "#ffd985"],
    night: ["#141933", "#7188bc"],
    ruins: ["#492734", "#ffac51"],
    lagoon: ["#185672", "#77eddc"],
    clockwork: ["#5c3140", "#ffbc64"],
    symphony: ["#393266", "#c1a7ff"],
  }[id];
  ctx.fillStyle = lacquer;
  ctx.fillRect(0, 128, 256, 32);
  ctx.fillStyle = trim;
  ctx.fillRect(0, 138, 256, 5);
  ctx.fillStyle = "#141934";
  ctx.fillRect(0, 152, 256, 8);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Project onto the existing rounded boxes. The markings move, fade and break with the keys.
export function mapKey(p: Platform, top: THREE.BufferGeometry, base: THREE.BufferGeometry) {
  const face = top.attributes.position;
  for (let i = 0; i < face.count; i++) {
    const u = face.getX(i) / p.width + .5, v = face.getZ(i) / p.depth + .5;
    top.attributes.uv.setXY(i, ((p.behavior === "crumble" ? 128 : 0) + 2 + 124 * u) / 256, 1 - (2 + 124 * v) / 160);
  }
  const edge = base.attributes.position;
  for (let i = 0; i < edge.count; i++) {
    base.attributes.uv.setXY(i, .5, (16 + 28 * edge.getY(i) / CASE_THICKNESS) / 160);
  }
}
