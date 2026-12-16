import { createKeepCamera, followKeep } from "./framing";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { REGIONS } from "../../engine/regions";
import { it, expect } from "vitest";
import { type Mesh, Raycaster, Vector3, Texture } from "three";
import { Workshop } from "./workshop";
import { architecture } from "./architecture";
import { vessel, harbour } from "./harbour";
import { bays, flights, well } from "../../engine/citadel";
import { links, points } from "../../engine/citadel-paths.fixture";

it("keeps trim, rigging and architecture out of the walking lanes", () => {
  const b = new Workshop();
  architecture(b);
  harbour(b);
  vessel(b);
  const texture = new Texture();
  const region = b.build(texture);
  try {
    const meshes = region.group.children.filter((mesh) => mesh.castShadow);
    const ray = new Raycaster();
    // Positive control for the rendered salt store, independent of physics.
    ray.set(new Vector3(0, 14, 48), new Vector3(0, 0, -1));
    ray.far = 6;
    expect(ray.intersectObjects(meshes).length).toBeGreaterThan(0);
    // The well was walkable across an invisible disc. Check the actual grate.
    ray.set(new Vector3(well.x, 16, well.z), new Vector3(0, -1, 0));
    expect(ray.intersectObjects(meshes)[0].point.y).toBeCloseTo(13);
    // Sightline from the lantern landing to the centre of the open grate.
    ray.set(new Vector3(-11, 7.6, -16.4), new Vector3(0, 25.7, 2.78).normalize());
    ray.far = 26;
    expect(ray.intersectObjects(meshes).map((hit) => hit.point.toArray())).toEqual([]);
    // Each transverse aisle must also be clear in the drawn model.
    for (const bay of bays) {
      if (!bay.next) continue;
      for (const height of [1.5, 2.5]) {
        ray.set(new Vector3(bay.x, bay.y + height, bay.z), new Vector3(1, 0, 0));
        ray.far = 6;
        expect(ray.intersectObjects(meshes).map((hit) => hit.point.toArray()), JSON.stringify(bay)).toEqual([]);
      }
    }
    for (const [key, via] of Object.entries(links)) {
      const path = [points[key[0]], ...via, points[key[1]]];
      for (let j = 1; j < path.length; j++) {
        const a = new Vector3(...path[j - 1]),
          end = new Vector3(...path[j]);
        // A falling body follows a parabola, covered by the player simulation.
        if (["RF", "SC"].includes(key) && end.y !== a.y) continue;
        const stops = [a, end];
        if (a.y !== end.y) {
          // Follow the approach, grade and upper landing separately.
          // A straight ray between corners would intersect the steps themselves.
          const flight = flights.find(({ treads, dx, dz }) => {
            const start = treads[0];
            return (
              Math.abs((a.x - start.x) * dz - (a.z - start.z) * dx) < 0.1 &&
              start.top - 0.25 === Math.min(a.y, end.y) &&
              treads.at(-1)!.top === Math.max(a.y, end.y)
            );
          });
          if (!flight) throw new Error("Missing flight " + key);
          const { treads, dx, dz } = flight;
          const first = treads[0],
            last = treads.at(-1)!;
          const low = new Vector3(first.x - dx * 0.25, first.top - 0.25, first.z - dz * 0.25);
          const high = new Vector3(last.x + dx * 0.25, last.top, last.z + dz * 0.25);
          stops.splice(1, 0, ...(a.y < end.y ? [low, high] : [high, low]));
        }
        for (let i = 1; i < stops.length; i++) {
          const start = stops[i - 1],
            finish = stops[i];
          ray.far = start.distanceTo(finish);
          if (ray.far < 0.01) continue;
          const dir = finish.clone().sub(start).normalize();
          for (const h of [0.6, 1.6, 1.92])
            for (const s of [-0.55, 0, 0.55]) {
              ray.set(start.clone().add(new Vector3(dir.z * s, h, -dir.x * s)), dir);
              const hits = ray.intersectObjects(meshes);
              expect(
                hits.map((hit) => hit.point.toArray()),
                key + " segment " + j,
              ).toEqual([]);
            }
        }
      }
    }
  } finally {
    region.dispose();
    texture.dispose();
  }
});

it("keeps pillars opaque in front of the eye and the sail loft wall opaque behind it", () => {
  const b = new Workshop();
  architecture(b);
  harbour(b);
  vessel(b);
  const texture = new Texture();
  const region = b.build(texture);
  const meshes = region.group.children.filter((mesh) => mesh.castShadow);
  const ray = new Raycaster();
  const offset = new Vector3(...REGIONS.citadel.camera);
  const p = new Vector3();
  let obstructed = 0;
  try {
    for (const [x, y, z] of [
      [34, 28, -22], [-45.22, 20, 54.42],
      [-32.15, 32, -7.25], [-29, 32, -5], [-26, 32, -8.57], [-29, 32, -14],
      [-43, 20, 51], [-40, 20, 51], [-56, 26, -22.4], [30, 22, -1], [38, 0, 12],
      [25.05, 0, 21.08],
      [24, 0, 21],
      [45, 36.625, -26],
      [45, 38, -30.32],
      [30.31, 38, -28.88],
      [39.31, 51.78, -38],
      [-19.3, 52, -36.06],
      [14.85, 60, -50],
      [-63.41, 26, -7.38],
      [28.029, 25, -16], // floor medallion above the cathedral stairs
      [30.389, 25.374, -14.502],
      [-28.911, 52, -42.738],
    ]) {
      p.set(x, y, z);
      for (let i = 0; i < 16; i++) {
        const yaw = (i * Math.PI) / 8;
        const eye = new Vector3(),
          target = new Vector3();
        const camera = createKeepCamera();
        followKeep(camera, eye, target, p, y, yaw, offset, 1 / 60);
        const at = JSON.stringify({ x, y, z, i });
        const arm = Math.hypot(offset.z, offset.y - 1.55);
        const full = camera.distance >= arm - 1e-6;
        if (full) {
          expect(eye.distanceTo(p), at).toBeCloseTo(offset.length(), 6);
          expect(target.distanceTo(p), at).toBeCloseTo(1.55, 6);
        } else {
          expect(terrainCameraBlocked(TERRAINS.citadel, eye.x, eye.y, eye.z, 0.4), at).toBe(true);
        }
        expect(eye.x - x, at).toBeCloseTo(Math.sin(yaw) * camera.distance * offset.z / arm, 6);
        expect(eye.z - z, at).toBeCloseTo(Math.cos(yaw) * camera.distance * offset.z / arm, 6);
        ray.far = eye.distanceTo(target) - 0.04;
        ray.set(eye, target.clone().sub(eye).normalize());
        const hits = ray.intersectObjects(meshes);
        if (x === -32.15) expect(hits.length, at).toBe(0);
        if ((x === 34 || x === -45.22) && i === 0) {
          expect(full).toBe(x === 34);
          // At the loft, trace back from the lens to the room's rear wall.
          let solid = hits;
          if (x === -45.22) {
            expect(eye.z).toBeLessThan(56.6);
            ray.set(eye, new Vector3(0, 0, 1));
            ray.far = 0.4;
            solid = ray.intersectObjects(meshes);
          }
          expect(solid.length, "solid pillar or sail loft wall").toBeGreaterThan(0);
          for (const hit of solid) {
            const mesh = hit.object as Mesh;
            for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
              expect(mat.transparent).toBe(false);
              expect(mat.opacity).toBe(1);
              expect(mat.clippingPlanes).toBeNull();
            }
          }
          const stationary = eye.clone();
          for (let frame = 0; frame < 120; frame++) followKeep(camera, eye, target, p, y, yaw, offset, 1 / 60);
          expect(camera.yaw).toBe(yaw);
          expect(eye.distanceTo(stationary)).toBeLessThan(1e-6);
          const manualYaw = x === 34 ? Math.PI / 6 : Math.PI / 2;
          for (let frame = 0; frame < 120; frame++) followKeep(camera, eye, target, p, y, manualYaw, offset, 1 / 60);
          expect(camera.distance).toBeCloseTo(arm, 6);
          ray.far = eye.distanceTo(target) - 0.04;
          ray.set(eye, target.clone().sub(eye).normalize());
          expect(ray.intersectObjects(meshes), at).toHaveLength(0);
        }
        if (hits.length) obstructed++;
      }
    }
  } finally {
    region.dispose();
    texture.dispose();
  }
  expect(obstructed).toBeGreaterThan(0);
});

it("holds the view steady past the lights after dropping from the broken deck", () => {
  const p = new Vector3(-6, 32, -10);
  const eye = new Vector3(),
    look = new Vector3();
  const offset = new Vector3(...REGIONS.citadel.camera);
  for (const fps of [30, 60, 120]) {
    const camera = createKeepCamera();
    const step = (floor: number) => {
      followKeep(camera, eye, look, p, floor, 0, offset, 1 / fps);
      expect(eye.x).toBeCloseTo(look.x);
      expect(eye.y - look.y).toBeCloseTo((eye.z - look.z) * 0.3);
    };
    for (let i = 0; i < 2 * fps; i++) {
      const t = i / fps;
      p.set(-6, Math.max(6, 32 - 11 * t * t), Math.max(-14.49, -12.6 - t * 3.4));
      step(p.y > 6 ? 32 : 6);
    }
    for (let i = 0; i < 2 * fps; i++) step(6);
    const stableEye = eye.clone().sub(p);
    const stablePitch = camera.pitch;
    for (const [x, z] of [
      [-10.53, -14.49],
      [-10.53, -16.36],
      [-10.53, -14.02],
      [-6, -14.02],
    ]) {
      const start = p.clone(),
        end = new Vector3(x, 6, z);
      const steps = Math.ceil((start.distanceTo(end) * fps) / 4.2);
      for (let i = 1; i <= steps; i++) {
        p.lerpVectors(start, end, i / steps);
        step(6);
        expect(eye.clone().sub(p).distanceTo(stableEye)).toBeLessThan(0.01);
        expect(camera.pitch).toBe(stablePitch);
      }
    }
  }
});

it("keeps the full camera distance across the bent gate stair, including both handrails", () => {
  const p = new Vector3();
  const eye = new Vector3(), look = new Vector3();
  const offset = new Vector3(...REGIONS.citadel.camera);
  const arm = Math.hypot(offset.z, offset.y - 1.55);
  expect(arm).toBeGreaterThan(8);
  for (const fps of [30, 60, 120]) {
    for (const z of [39.2, 41, 42.8]) {
      const state = createKeepCamera();
      const frames = Math.ceil((18 * fps) / 4.2);
      for (let i = 0; i <= 2 * frames; i++) {
        // Approach from the turn, climb west from x=-16, then come back down.
        const x = -32 + (18 * Math.abs(i - frames)) / frames;
        const y = 12 + Math.max(0, Math.min(8, (-16 - x) / 2 + 0.125));
        p.set(x, y, z);
        followKeep(state, eye, look, p, y, 0, offset, 1 / fps);
        if (Math.abs(eye.distanceTo(look) - arm) > 0.001) {
          throw new Error(JSON.stringify({ fps, i, p, arm, eye, look, state }));
        }
      }
    }
  }
});
