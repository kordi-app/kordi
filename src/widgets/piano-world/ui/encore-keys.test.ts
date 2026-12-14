import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { COURSES } from "../engine/course";
import { createKeySight, fadeOverheadKey } from "./encore-keys";

describe("encore camera clearance", () => {
  it("tracks a moving overhead step, with no fade underfoot or beyond the camera", () => {
    const sight = createKeySight();
    const origin = new THREE.Vector3();
    const eye = new THREE.Vector3(0, 10, 10);
    const step = { ...COURSES.symphony.platforms[0], x: 0, y: 5.8, z: 5 };
    sight.aim(origin, eye);
    expect(sight.blockedBy(step, origin)).toBe(true);
    expect(sight.blockedBy(step, new THREE.Vector3(3, 0, 0))).toBe(false);
    expect(sight.blockedBy(step, new THREE.Vector3(0, 0, -5))).toBe(false);
    expect(sight.blockedBy(step, new THREE.Vector3(0, -5, -5))).toBe(false);
    expect(sight.blockedBy(step, new THREE.Vector3(0, 6, 6))).toBe(false);
    sight.aim(origin, new THREE.Vector3(10, 10, 0));
    expect(sight.blockedBy(step, origin)).toBe(false);
  });

  it("restores the slab without revealing inactive stars or changing shared ornaments", () => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const trim = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const outline = new THREE.LineSegments();
    slab.visible = outline.visible = false;
    const group = new THREE.Group().add(slab, trim, outline);
    fadeOverheadKey(group, .12);
    expect(slab.material.opacity).toBe(.12);
    expect(slab.material.depthWrite).toBe(false);
    expect(trim.visible).toBe(false);
    expect(trim.material.opacity).toBe(1);
    fadeOverheadKey(group, 1);
    expect(slab.material.transparent).toBe(false);
    expect(slab.material.depthWrite).toBe(true);
    expect(trim.visible).toBe(true);
    expect(slab.visible).toBe(false);
    expect(outline.visible).toBe(false);
  });
});
