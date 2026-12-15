import { Box3, MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import type { FishingMotion } from "@/entities/character";
import { displayLength, fishMeasurements } from "../fish-scale";
import { FISH, type Fish } from "../../../lib/fishing-catalog";
import { loadBlenderFish } from "./blender-fish";

type HeldSpecimen = {
  geometry: BufferGeometry;
  grip: Pick<NonNullable<FishingMotion["catchGrip"]>, "mouth" | "clearance" | "upright" | "sections">;
  sweep?: number;
  finFlex?: number;
};
const prepared = new Map<Fish, Promise<HeldSpecimen>>();

/** Bound the rendered fish across both signed shape keys, not just the rest pose. */
function movingExtents(geometry: BufferGeometry) {
  const positions = geometry.getAttribute("position");
  const morphs = geometry.morphAttributes.position ?? [];
  const slices = Array.from({ length: 24 }, () => new Box3());
  const corner = new Vector3();
  const reach: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < positions.count; i++) {
    const px = positions.getX(i), py = positions.getY(i), pz = positions.getZ(i);
    let x = 0, y = 0, z = 0;
    for (const delta of morphs) {
      x += Math.abs(delta.getX(i));
      y += Math.abs(delta.getY(i));
      z += Math.abs(delta.getZ(i));
    }
    const box = slices[MathUtils.clamp(Math.floor((px + .5) * slices.length), 0, slices.length - 1)];
    box.expandByPoint(corner.set(px-x, py-y, pz-z));
    box.expandByPoint(corner.set(px+x, py+y, pz+z));
    x += Math.abs(px);
    y += Math.abs(py);
    z += Math.abs(pz);
    reach[0] = Math.max(reach[0], x);
    reach[1] = Math.max(reach[1], y);
    reach[2] = Math.max(reach[2], z);
  }
  const sections = slices.filter(box => !box.isEmpty()).map(({ min, max }) => [
    (max.x + min.x)/2, (max.z + min.z)/2, (max.x - min.x)/2,
    Math.max(Math.abs(min.y), Math.abs(max.y)), (max.z - min.z)/2,
  ] as const);
  return { clearance: reach, sections };
}

// Carry the manta facing out. Its free tail hangs down and sweeps under one wing.
// Pose only the catch copy, leaving the swimming and catalogue models untouched.
function tuckMantaTail(geometry: BufferGeometry) {
  const points = geometry.getAttribute("position");
  // In the source sculpt the wings end at X ≈ -.36. The first tail ring
  // beyond the hinge sits at -.71. Leave the root attached to the disc.
  const hinge = new Vector3(-.42, -.12, 0);
  const axis = new Vector3(0, -.8, .6);
  const turn = new Matrix4();
  const point = new Vector3();
  const directions = [
    geometry.getAttribute("normal"),
    ...(geometry.morphAttributes.position ?? []),
    ...(geometry.morphAttributes.normal ?? []),
  ];
  for (let i = 0; i < points.count; i++) {
    const length = hinge.x - points.getX(i);
    if (length < .06) continue;
    turn.makeRotationAxis(axis, 1.68 + .46 * length);
    point.fromBufferAttribute(points, i).sub(hinge).applyMatrix4(turn).add(hinge);
    points.setXYZ(i, point.x, point.y, point.z);
    for (const delta of directions) {
      point.fromBufferAttribute(delta, i).applyMatrix4(turn);
      delta.setXYZ(i, point.x, point.y, point.z);
    }
  }
}

/** Fit the actual specimen to the arms. Flat fish bank to show their wings and dorsal markings. */
export function fitForHands(fish: Fish, geometry: BufferGeometry): HeldSpecimen {
  const mouth = new Vector3().fromArray(fishMeasurements[fish]);
  if (fish === "mantaRay") tuckMantaTail(geometry);
  const upright = fish === "seahorse";
  const bank = upright ? [0, 0] : fish === "mantaRay" ? [0.24, -Math.PI / 2]
    : fish === "stingray" ? [0.70, 0.38]
    : fish === "crayfish" || fish === "halibut" ? [0.76, 0.14]
    : fish === "hammerhead" ? [0.23, 0.06]
    : [0.12, 0.10];
  const rotation = new Matrix4().makeRotationX(bank[0]).multiply(new Matrix4().makeRotationY(bank[1]));
  // The Blender shape keys are relative deltas. Rotate them with the fish,
  // but don't move their origin when the base geometry is centered.
  for (const positions of geometry.morphAttributes.position ?? []) positions.applyMatrix4(rotation);
  for (const normals of geometry.morphAttributes.normal ?? []) normals.applyMatrix4(rotation);
  geometry.applyMatrix4(rotation);
  const points = geometry.getAttribute("position");
  const box = new Box3();
  const point = new Vector3();
  for (let i = 0; i < points.count; i++) box.expandByPoint(point.fromBufferAttribute(points, i));
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  // Keep the wing roots level with the palms even when the hanging tail
  // changes the bounding box. Both the GLB and fallback share this plane.
  if (fish === "mantaRay") center.y = 0;
  // Keep cached morph offsets in a bounded reference frame.
  const scale = 1 / (upright ? size.y : size.x);
  geometry.translate(-center.x, -center.y, -center.z);
  const scaleDeltas = new Matrix4().makeScale(scale, scale, scale);
  for (const positions of geometry.morphAttributes.position ?? []) positions.applyMatrix4(scaleDeltas);
  geometry.scale(scale, scale, scale);
  mouth.applyMatrix4(rotation).sub(center).multiplyScalar(scale);
  return {
    geometry,
    grip: {
      upright,
      mouth: [mouth.x, mouth.y, mouth.z],
      ...movingExtents(geometry),
    },
  };
}

// A fin or cephalofoil can be far below or behind the actual belly.
// Pick a separate rear-facing contact on each side of the trunk once at mount.
function palmContact(geometry: BufferGeometry, scale: number, x: number, rear: number, palmY: number): [number, number, number] {
  const points = geometry.getAttribute("position");
  const offsets = geometry.morphAttributes.position ?? [];
  let best = Infinity, index = 0;
  for (let i = 0; i < points.count; i++) {
    const dx = points.getX(i)*scale - x;
    const y = points.getY(i)*scale, z = points.getZ(i)*scale;
    // Prefer the lower curve of the belly over the moving tips of fins.
    const motion = offsets.reduce((sum, delta) => sum + Math.abs(delta.getZ(i)) + Math.abs(delta.getY(i)), 0);
    const score = 1.8*dx*dx + (y - palmY)**2 + 7*(z + rear)**2 + motion*scale*.5;
    if (score < best) { best = score; index = i; }
  }
  return [points.getX(index)*scale, points.getY(index)*scale, points.getZ(index)*scale];
}

export function sizeCatch(model: HeldSpecimen, fish: Fish, sample?: { mm: number; grams: number }) {
  const { mouth, clearance, upright } = model.grip;
  const scale = displayLength(sample?.mm ?? FISH[fish].cm * 10);
  const kg = (sample?.grams ?? FISH[fish].grams) / 1000;
  const scaled = ([x,y,z]: readonly number[]): [number, number, number] => [x*scale, y*scale, z*scale];
  const palmSpan = MathUtils.clamp(clearance[0] * scale * .49, .09, .37);
  const sections = model.grip.sections?.map(([x,z,w,h,d]) => [x*scale,z*scale,w*scale,h*scale,d*scale] as const);
  let rear = 0;
  for (const [x,z,w,,d] of sections ?? []) {
    if (Math.abs(x)-w < .68) rear = Math.max(rear, d-z);
  }
  const palmY = fish === "mantaRay" ? 0 : -.19;
  const support = [
    palmContact(model.geometry, scale, -palmSpan, rear, palmY),
    palmContact(model.geometry, scale, palmSpan, rear, palmY),
  ] as const;
  const grip = {
    upright, mouth: scaled(mouth), clearance: scaled(clearance),
    effort: Math.min(1, Math.sqrt(kg / 110)),
    sections,
    palmSpan, support,
    belly: Math.min(clearance[1] * scale * .62, .31),
  };
  return { grip, scale };
}

async function loadSpecimen(fish: Fish) {
  const model = await loadBlenderFish(fish);
  if (model) {
    return {
      ...fitForHands(fish, model.geometry.clone()),
      sweep: model.sweep,
      finFlex: model.finFlex,
    };
  }
  // The catalogue's procedural source stays available when the asset request fails.
  const { buildFishModel } = await import("./specimen");
  return fitForHands(fish, buildFishModel(fish));
}

export function prepareCaughtSpecimen(fish: Fish) {
  let specimen = prepared.get(fish);
  if (!specimen) {
    specimen = loadSpecimen(fish);
    prepared.set(fish, specimen);
  }
  return specimen;
}
