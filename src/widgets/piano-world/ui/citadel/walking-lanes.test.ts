import { clearKeepCamera, frameKeep } from "./framing";
import { keepScenery, trackKeepScenery } from "./scenery";
import { REGIONS } from "../../engine/regions";
import { it, expect } from "vitest";
import { Raycaster, Vector3, Texture } from "three";
import { Workshop } from "./workshop";
import { architecture } from "./architecture";
import { vessel, harbour } from "./harbour";
import { flights } from "../../engine/citadel";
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
    // Sightline from the lantern landing to the centre of the open grate.
    ray.set(new Vector3(-11, 7.6, -16.4), new Vector3(0, 25.7, 2.78).normalize());
    ray.far = 26;
    expect(ray.intersectObjects(meshes).map((hit) => hit.point.toArray())).toEqual([]);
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

it("keeps the avatar visible past the wheel, arch ribs, roofs and trees without cutting walls", () => {
  const b = new Workshop();
  architecture(b);
  harbour(b);
  vessel(b);
  const texture = new Texture();
  const region = b.build(texture);
  const meshes = region.group.children.filter((mesh) => mesh.castShadow);
  const ray = new Raycaster();
  const axis = new Vector3(0, 1, 0);
  const p = new Vector3();
  const release = trackKeepScenery(p, region.group);
  try {
    for (const [x, y, z] of [
      [25.05, 0, 21.08], [24, 0, 21], [45, 36.625, -26], [45, 38, -30.32],
      [30.31, 38, -28.88], [39.31, 51.78, -38], [-19.3, 52, -36.06], [14.85, 60, -50],
      [-63.41, 26, -7.38], [30.389, 25.374, -14.502], [-28.911, 52, -42.738],
    ]) {
      p.set(x, y, z);
      for (let i = 0; i < 16; i++) {
        const yaw = i * Math.PI / 8;
        const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(axis, yaw).add(p);
        const look = new Vector3(0, 0.6, -1.2).applyAxisAngle(axis, yaw).add(p);
        frameKeep(eye, look, p, y);
        clearKeepCamera(eye, look, p, y, yaw);
        const target = new Vector3(x, y + 1.25, z);
        ray.far = eye.distanceTo(target) - 0.04;
        ray.set(eye, target.sub(eye).normalize());
        const at = JSON.stringify({ x, y, z, i });
        expect(ray.far, at).toBeGreaterThan(1);
        expect(ray.intersectObjects(meshes).length, at).toBe(0);
      }
    }
  } finally {
    release();
    region.dispose();
    texture.dispose();
  }
  expect(keepScenery(p)).toBeUndefined();
});
