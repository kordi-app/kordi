import { BufferGeometry, Vector3 } from "three";
import { HALL_FRONT_PIER } from "../../engine/hall-pier";
import { SEA } from "../../engine/water";
import { atPianoShore, COAST_ROCKS, PIANO_REEFS, reefPose, shoreRockModel, shoreRockPose } from "./coast-rocks";
import type { HallFallsMeshes } from "./hall-falls-assets";

export const SURF_ATLAS = { x: HALL_FRONT_PIER.x - 32, z: SEA.zMax - 1, width: 64, depth: 19, columns: 320, rows: 128, reach: 2.6 };
type Pose = ReturnType<typeof shoreRockPose>;
type Edge = readonly [x1: number, z1: number, x2: number, z2: number];
export type SurfImpact = { x: number; z: number; size: number };

/** Intersect the rendered mesh with the mean waterline, not its bounding box. */
export function waterlineEdges(geometry: BufferGeometry, pose: Pose): Edge[] {
  const pos = geometry.getAttribute("position");
  const index = geometry.index;
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  const vertices = Array.from({ length: pos.count }, (_, i) => {
    const x = pos.getX(i) * pose.sx;
    const z = pos.getZ(i) * pose.sz;
    return new Vector3(pose.x + c * x + s * z, pose.y + pos.getY(i) * pose.sy - SEA.level, pose.z - s * x + c * z);
  });
  const edges: Edge[] = [];
  const a = new Vector3();
  const b = new Vector3();
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    let hits = 0;
    for (let j = 0; j < 3; j++) {
      const k = i + j;
      const l = i + (j + 1) % 3;
      const from = vertices[index?.getX(k) ?? k];
      const to = vertices[index?.getX(l) ?? l];
      if ((from.y > 0) === (to.y > 0)) continue;
      (hits++ === 0 ? a : b).lerpVectors(from, to, from.y / (from.y - to.y));
    }
    if (hits === 2 && a.distanceToSquared(b) > 1e-8) edges.push([a.x, a.z, b.x, b.z]);
  }
  return edges;
}

/** RGBA: edge distance, local z/x, and distance along z from the first impact. Static after loading. */
export function buildSurfContact(models: HallFallsMeshes, stride: number) {
  const { x: x0, z: z0, columns, rows, reach, width, depth } = SURF_ATLAS;
  const dx = width / columns;
  const dz = depth / rows;
  const nearest = new Float32Array(columns * rows).fill(reach * reach);
  const data = new Uint8Array(columns * rows * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = data[i + 2] = data[i + 3] = 128;
  }
  const impacts: SurfImpact[] = [];
  const encode = (n: number) => Math.round(Math.max(0, Math.min(1, 0.5 + n / 9)) * 255);

  function add(source: BufferGeometry, pose: Pose, spray: number) {
    let seaward = -Infinity;
    let impactX = pose.x;
    const edges = waterlineEdges(source, pose);
    for (const [ax, az, bx, bz] of edges) {
      if (az > seaward) { seaward = az; impactX = ax; }
      if (bz > seaward) { seaward = bz; impactX = bx; }
    }
    for (const [ax, az, bx, bz] of edges) {
      const vx = bx - ax;
      const vz = bz - az;
      const inv = 1 / (vx * vx + vz * vz);
      const left = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / dx));
      const right = Math.min(columns - 1, Math.floor((Math.max(ax, bx) + reach - x0) / dx));
      const near = Math.max(0, Math.floor((Math.min(az, bz) - reach - z0) / dz));
      const far = Math.min(rows - 1, Math.floor((Math.max(az, bz) + reach - z0) / dz));
      for (let row = near; row <= far; row++) {
        const z = z0 + (row + 0.5) * dz;
        for (let col = left; col <= right; col++) {
          const x = x0 + (col + 0.5) * dx;
          const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) * inv));
          const sq = (x - ax - t * vx) ** 2 + (z - az - t * vz) ** 2;
          const pixel = row * columns + col;
          if (sq >= nearest[pixel]) continue;
          nearest[pixel] = sq;
          const i = pixel * 4;
          data[i] = Math.round(Math.sqrt(sq) / reach * 255);
          data[i + 1] = encode(z - pose.z);
          data[i + 2] = encode(x - pose.x);
          data[i + 3] = encode(z - seaward);
        }
      }
    }
    if (spray > 0 && Number.isFinite(seaward)) impacts.push({ x: impactX, z: seaward, size: spray });
  }

  for (const { scatter, large, small } of COAST_ROCKS) {
    if (scatter % stride !== 0) continue;
    if (atPianoShore(large)) add(shoreRockModel(large, models), shoreRockPose(large), large.size > 1.03 ? large.size : 0);
    if (atPianoShore(small)) add(shoreRockModel(small, models), shoreRockPose(small), 0);
  }
  for (const reef of PIANO_REEFS) add(models[reef.part], reefPose(reef), 1.7);
  return { data, impacts };
}
