"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SEA, STREAM_LEVEL } from "../../engine/water";
import { mirrorTick, REFLECTION_WATERS, waterInView, type ReflectionWater } from "./reflection-budget";

/**
 * A soft mirror for the water, on capable devices only: the scene drawn once
 * more from under the surface into a small target, which the water's shader
 * samples blurred and wobbled by its ripples (see water.tsx, REFLECT). The
 * weaker tiers never mount this, so they never draw the scene twice.
 *
 * The sea and inland water have separate reflection planes. Draw at most one
 * per frame and only while that water is in shot.
 */

/** The target is this fraction of the canvas (in CSS pixels): low on purpose, the blur is the look */
const SCALE = 0.45;
const WATER_HEIGHT: Record<ReflectionWater, number> = { sea: SEA.level, inland: STREAM_LEVEL };

/** What the water's materials read (shared uniform objects: every water sees the same mirror) */
const createUniforms = () => ({
  uRefl: { value: null as THREE.Texture | null },
  uReflMatrix: { value: new THREE.Matrix4() },
  uReflTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
  uReflOn: { value: 0 },
});
const mirrors = { sea: createUniforms(), inland: createUniforms() };
export function reflectionUniforms(kind: "sea" | "stream" | "pool") {
  return mirrors[kind === "sea" ? "sea" : "inland"];
}

/** The water, and details painted onto it, do not appear in their own reflection. */
const exclusions: THREE.Object3D[] = [];
export function excludeFromWaterReflection(surface: THREE.Object3D | null) {
  if (!surface) return;
  exclusions.push(surface);
  return () => {
    const i = exclusions.indexOf(surface);
    if (i >= 0) exclusions.splice(i, 1);
  };
}

// scratch, reused every frame
export const MIRROR_ONLY = 1 << 2;
const mirror = new THREE.PerspectiveCamera();
mirror.layers.mask |= MIRROR_ONLY;
const eye = new THREE.Vector3();
const ahead = new THREE.Vector3();
const up = new THREE.Vector3();
const plane = new THREE.Plane();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
const clearColour = new THREE.Color();
const view = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const UP = new THREE.Vector3(0, 1, 0);
const onPlane = new THREE.Vector3();
const wasVisible: boolean[] = [];

function drawMirror(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, water: ReflectionWater) {
  // the camera, mirrored in the water
  camera.getWorldPosition(eye);
  camera.getWorldDirection(ahead).add(eye);
  up.set(0, 1, 0).transformDirection(camera.matrixWorld);
  const level = WATER_HEIGHT[water];
  mirror.position.set(eye.x, 2 * level - eye.y, eye.z);
  mirror.up.set(up.x, -up.y, up.z);
  mirror.lookAt(ahead.x, 2 * level - ahead.y, ahead.z);
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

  // world position → where to look in the mirror's picture
  mirrors[water].uReflMatrix.value
    .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    .multiply(mirror.projectionMatrix)
    .multiply(mirror.matrixWorldInverse);

  // nothing under the water belongs in the picture: slant the near plane onto it
  // (Lengyel's oblique clipping, as three's Reflector does it)
  plane.setFromNormalAndCoplanarPoint(UP, onPlane.set(0, level - 0.02, 0)).applyMatrix4(mirror.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = mirror.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  p[2] = clip.x;
  p[6] = clip.y;
  p[10] = clip.z + 1 - 0.003;
  p[14] = clip.w;

  for (let i = 0; i < exclusions.length; i++) {
    wasVisible[i] = exclusions[i].visible;
    exclusions[i].visible = false;
  }
  const background = scene.background;
  const shadows = gl.shadowMap.autoUpdate;
  const previous = gl.getRenderTarget();
  const alpha = gl.getClearAlpha();
  gl.getClearColor(clearColour);
  // an empty sky stays transparent, so the water keeps its own sky colour there
  scene.background = null;
  gl.setClearColor(0x000000, 0);
  gl.shadowMap.autoUpdate = false; // the shadows of this frame's real pass will do
  try {
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, mirror);
  } finally {
    gl.setRenderTarget(previous);
    gl.shadowMap.autoUpdate = shadows;
    gl.setClearColor(clearColour, alpha);
    scene.background = background;
    for (let i = 0; i < exclusions.length; i++) exclusions[i].visible = wasVisible[i];
  }
}

export function WaterReflection() {
  const last = useRef({ sea: -Infinity, inland: -Infinity });
  const lastView = useMemo(() => ({ sea: new THREE.Matrix4(), inland: new THREE.Matrix4() }), []);
  const targets = useMemo(() => {
    function makeTarget() {
      // These reduced mirrors are blurred in the water shader. A multisample
      // resolve into the sRGB target fails on WebGL via Metal.
      const t = new THREE.WebGLRenderTarget(256, 160, { depthBuffer: true, stencilBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      t.texture.generateMipmaps = false;
      // Match the screen's tone-mapped color space without compiling a second set of materials.
      t.texture.colorSpace = THREE.SRGBColorSpace;
      (t as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      return t;
    }
    return { sea: makeTarget(), inland: makeTarget() };
  }, []);

  useEffect(() => {
    for (const water of REFLECTION_WATERS) mirrors[water].uRefl.value = targets[water].texture;
    return () => {
      for (const water of REFLECTION_WATERS) {
        mirrors[water].uRefl.value = null;
        mirrors[water].uReflOn.value = 0;
        targets[water].dispose();
      }
    };
  }, [targets]);

  // Before the frame is drawn. (This runs ahead of the world's own frame, so the
  // mirror is one frame behind the camera: its picture and its matrix agree with
  // each other, which is what the water needs.)
  useFrame(({ gl, scene, camera, size, clock }) => {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const width = Math.max(64, Math.round(size.width * SCALE));
    const height = Math.max(64, Math.round(size.height * SCALE));
    const now = clock.elapsedTime;
    let next: ReflectionWater | null = null;
    for (const water of REFLECTION_WATERS) {
      const target = targets[water];
      if (!waterInView(frustum, water)) {
        mirrors[water].uReflOn.value = 0;
        last.current[water] = -Infinity;
      } else if (mirrorTick(now, last.current[water], true, target.width !== width || target.height !== height, lastView[water].equals(view))
        && (next === null || last.current[water] < last.current[next])) {
        next = water;
      }
    }
    if (!next) return;
    const target = targets[next];
    if (target.width !== width || target.height !== height) {
      target.setSize(width, height);
      mirrors[next].uReflTexel.value.set(1 / width, 1 / height);
    }
    drawMirror(gl, scene, camera, target, next);
    lastView[next].copy(view);
    last.current[next] = now;
    mirrors[next].uReflOn.value = 1;
  });

  return null;
}
