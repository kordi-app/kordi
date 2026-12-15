import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Euler, Mesh, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CATCH_BODY_FRONT, catchPose, placeCatch, type FishingMotion } from "@/entities/character";
import { FISH, SPECIES } from "../../../lib/fishing-catalog";
import { GIANT_CATCH_MODELS, buildFishModel } from "./specimen";
import { displayLength, fishMeasurements, KORDI_SCALE, shadowSize } from "../fish-scale";
import { fitForHands, sizeCatch } from "./caught-specimen";

describe.each(SPECIES)("specimen %s", (fish) => {
  it("builds a centered, colored mesh for the catch and specimen views", () => {
    const model = buildFishModel(fish);
    try {
      model.computeBoundingBox();
      const center = model.boundingBox!.getCenter(new Vector3());
      const size = model.boundingBox!.getSize(new Vector3());
      const position = model.getAttribute("position");
      expect(center.length()).toBeLessThan(1e-6);
      expect([size.x, size.y, size.z].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      expect(model.getAttribute("color").count).toBe(position.count);
      expect(model.getAttribute("normal").count).toBe(position.count);
      // The base exporter packs linear colour into normalized bytes. A value
      // above 1 wraps to a dark channel and produces false bands on fin tips.
      const values = model.getAttribute("color").array;
      expect(values.every(value => value >= 0 && value <= 1)).toBe(true);
      expect(model.index!.count).toBeGreaterThan(0);
      expect(model.index!.count % 3).toBe(0);
      expect(model.index!.array.every((index) => index < position.count)).toBe(true);
    } finally {
      model.dispose();
    }
  });

  it("ships a WebP poster for use without WebGL", () => {
    const asset = new URL(`../../../../../../public/world/fish/${fish}.webp`, import.meta.url);
    const header = readFileSync(asset);
    expect(header.toString("ascii", 0, 4)).toBe("RIFF");
    expect(header.toString("ascii", 8, 12)).toBe("WEBP");
  });

  it("loads the species' colored 3D catch into a two-hand grip", async () => {
    const file = new URL(`../../../../../../public/world/fish/models/${fish}.glb`, import.meta.url);
    const bytes = Uint8Array.from(readFileSync(file)).buffer;
    const { scene, scenes } = await new GLTFLoader().parseAsync(bytes, "");
    expect(scenes).toHaveLength(1);
    expect(scene.children).toHaveLength(1);
    const mesh = scene.getObjectByName(fish);
    expect(mesh).toBeInstanceOf(Mesh);
    if (!(mesh instanceof Mesh)) throw new Error(fish);
    expect(mesh.geometry.hasAttribute("color")).toBe(true);
    const position = mesh.geometry.getAttribute("position");
    expect(mesh.morphTargetDictionary).toEqual({ TailSweep: 0, FinFlex: 1 });
    expect(mesh.geometry.morphTargetsRelative).toBe(true);
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    if (GIANT_CATCH_MODELS.has(fish)) {
      expect(mesh.geometry.morphAttributes.normal).toHaveLength(2);
    }
    const model = fitForHands(fish, mesh.geometry);
    const { geometry } = model;
    const mm = FISH[fish].cm * 10;
    const { grip, scale } = sizeCatch(model, fish);
    const larger = sizeCatch(model, fish, { mm: mm*1.3, grams: FISH[fish].grams*2 });
    expect(larger.scale).toBeGreaterThan(scale);
    expect(larger.grip.effort).toBeGreaterThanOrEqual(grip.effort);
    const [, , , side, forward, reach] = fishMeasurements[fish];
    expect(Math.abs(side)).toBeLessThan(.31);
    expect(forward).toBeGreaterThan(0);
    expect(forward).toBeLessThanOrEqual(reach/2 + 1e-5);
    if (fish === "hammerhead") {
      const big = sizeCatch(model, fish, { mm: 3000, grams: 160000 });
      expect(big.scale).toBeGreaterThan(2 * 1.43);
      expect(big.grip.effort).toBe(1);
      expect(shadowSize(fish,3000)[1]*reach).toBeCloseTo(displayLength(3000)*KORDI_SCALE);
    }
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    expect(grip.palmSpan).toBeLessThan(bounds.max.x * scale);
    expect(grip.belly).toBeLessThan(bounds.max.y * scale);
    expect(grip.mouth.every(Number.isFinite)).toBe(true);
    if (GIANT_CATCH_MODELS.has(fish)) expect(grip.effort).toBeGreaterThan(0.8);
    for (const offsets of geometry.morphAttributes.position!) {
      expect(offsets.count).toBe(position.count);
      const delta = new Vector3();
      let farthest = 0;
      for (let i = 0; i < offsets.count; i++) {
        farthest = Math.max(farthest, delta.fromBufferAttribute(offsets, i).length());
      }
      expect(farthest).toBeGreaterThan(0.001);
      expect(farthest).toBeLessThan(0.45);
    }
    // Test the actual vertices with both fins and tail bending toward the body.
    // The fish must stay clear while being reeled in, lifted, and pocketed.
    const state: FishingMotion = {
      caught: true, catchGrip: grip, reelAt: 10_000, castAt: 5000, biteAt: 10_000, endAt: 11_000,
      distance: 3, waterY: -0.04, reduced: false,
    };
    const point = new Vector3();
    const normal = new Vector3();
    const rotation = new Quaternion();
    // Invert the rendered transform independently. Both palms must land on
    // the specimen mesh, including oversized catches with asymmetric fins.
    for (const fit of [{ grip, scale }, larger]) {
      for (const elapsed of [1350, 1850]) {
        const pose = catchPose({ ...state, catchGrip: fit.grip }, state.reelAt + elapsed)!;
        const placed = placeCatch(pose, { x: .22, y: 1.4, z: .44 }, .024);
        rotation.setFromEuler(new Euler(0, .024, placed.roll)).invert();
        for (const palm of [placed.left, placed.right]) {
          const local = new Vector3(palm.x - placed.x, palm.y - placed.y, palm.z - placed.z)
            .divideScalar(placed.scale).applyQuaternion(rotation)
            .sub(new Vector3(...placed.pivot)).divideScalar(fit.scale);
          let nearest = Infinity;
          for (let i = 0; i < position.count; i++) {
            nearest = Math.min(nearest, point.fromBufferAttribute(position, i).distanceToSquared(local));
          }
          expect(nearest).toBeLessThan(1e-10);
          if (fish === "hammerhead") expect(palm.y).toBeGreaterThan(elapsed === 1350 ? .25 : .33);
        }
      }
    }
    for (const elapsed of [290, 680, 930, 1700, 2960, 3110]) {
      const pose = catchPose(state, state.reelAt + elapsed)!;
      for (const yaw of [-1, 1].map(sign => sign * (0.24 - 0.21 * pose.hands))) {
        const placed = placeCatch(pose, { x: 0.223, y: 1.4, z: 0.44 }, yaw);
        if (fish === "seahorse") {
          expect(placed.roll).toBe(0);
          expect(grip.mouth[1]).toBeGreaterThan(bounds.max.y * scale * .3);
          expect(grip.mouth[0]).toBeGreaterThan(bounds.max.x * scale * .7);
        }
        rotation.setFromEuler(new Euler(0, yaw, placed.roll)).invert();
        normal.set(0, 0, 1).applyQuaternion(rotation);
        const side = new Vector3(1, 0, 0).applyQuaternion(rotation);
        const pivot = point.set(...placed.pivot).dot(normal);
        const lateral = point.dot(side);
        let rear = Infinity;
        for (let i = 0; i < position.count; i++) {
          let z = point.fromBufferAttribute(position, i).dot(normal) * scale + pivot;
          const x = placed.x + placed.scale * (point.dot(side)*scale + lateral);
          let edge = Math.abs(x);
          for (const delta of geometry.morphAttributes.position!) {
            z -= Math.abs(point.fromBufferAttribute(delta, i).dot(normal)) * scale;
            edge -= Math.abs(point.dot(side)) * scale * placed.scale;
          }
          if (edge <= .55) rear = Math.min(rear, placed.z + placed.scale * z);
        }
        expect(rear).toBeGreaterThanOrEqual(CATCH_BODY_FRONT - 1e-6);
      }
    }
    geometry.dispose();
    mesh.material.dispose();
  });
});

it("cradles the manta by both wing roots with its tail hanging below the grip", async () => {
  const file = new URL("../../../../../../public/world/fish/models/mantaRay.glb", import.meta.url);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer, "");
  const mesh = scene.getObjectByName("mantaRay");
  if (!(mesh instanceof Mesh)) throw new Error("Missing mantaRay mesh");
  for (const geometry of [mesh.geometry, buildFishModel("mantaRay")]) {
    const rest = geometry.getAttribute("position").clone();
    const model = fitForHands("mantaRay", geometry);
    const posed = geometry.getAttribute("position");
    let tail = 0;
    for (let i = 1; i < rest.count; i++) if (rest.getX(i) < rest.getX(tail)) tail = i;
    for (const size of [.7, 1, 1.3]) {
      const { grip, scale } = sizeCatch(model, "mantaRay", { mm: 4450 * size, grams: 970000 * size ** 3 });
      const [left, right] = grip.support;
      expect(left[0]).toBeCloseTo(-right[0], 3);
      expect(right[0]).toBeGreaterThan(.28);
      expect(right[0]).toBeLessThan(.41);
      expect(posed.getY(tail) * scale).toBeLessThan(left[1] - .3);
      // Match the palm contacts to the original, unposed anatomy. The narrow
      // tail can also be close to a hand after it curves under the disc.
      for (const palm of grip.support) {
        const target = new Vector3(...palm).divideScalar(scale);
        const vertex = new Vector3();
        let index = -1;
        for (let i = 0; i < posed.count; i++) {
          if (vertex.fromBufferAttribute(posed, i).distanceToSquared(target) < 1e-10) {
            index = i;
            break;
          }
        }
        expect(index).toBeGreaterThanOrEqual(0);
        expect(rest.getX(index)).toBeGreaterThan(-.4);
        expect(Math.abs(rest.getZ(index))).toBeGreaterThan(.25);
        expect(Math.abs(rest.getZ(index))).toBeLessThan(.55);
      }
    }
    geometry.dispose();
  }
  mesh.material.dispose();
});

it("preserves the distinct proportions of the manta, sunfish and oarfish", () => {
  const extent = (fish: "mantaRay" | "oceanSunfish" | "oarfish") => {
    const geometry = buildFishModel(fish);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    geometry.dispose();
    return size;
  };
  const manta = extent("mantaRay");
  expect(manta.z).toBeGreaterThan(manta.x * 1.25);
  const sunfish = extent("oceanSunfish");
  expect(sunfish.y).toBeGreaterThan(sunfish.x * 1.4);
  const oarfish = extent("oarfish");
  expect(oarfish.x).toBeGreaterThan(oarfish.z * 7);
});
