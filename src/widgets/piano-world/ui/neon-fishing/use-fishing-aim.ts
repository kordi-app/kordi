import { useEffect, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HALL_AIM_RANGE, HALL_CAST_LENGTH, hallFishingCastAt, hallFishingTargetAt, streamFishingDefault, streamFishingTargetAt } from "../../engine/hall-shore";
import type { PlayerSim } from "../../engine/player";
import { SEA, STREAM_LEVEL } from "../../engine/water";
import type { CastTarget } from "../../fishing-target";
import { debugSeam } from "../../lib/debug-seam";
import { AIM_ARROWS, type AimPointer, type AimResult, type FishingAim } from "./aim";

const YAW_STEP = Math.PI / 30;
const REACH_STEP = 0.65;
type AimFocus = { point: CastTarget; source: "keyboard" | "pointer" | "cast" };

export function useFishingAim(
  sim: RefObject<PlayerSim>,
  apiRef: RefObject<FishingAim | null> | undefined,
  marker: RefObject<HTMLDivElement | null> | undefined,
  stream: boolean | undefined,
) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const update = useRef<(() => void) | null>(null);
  const focusRef = useRef<AimFocus | null>(null);

  useEffect(() => {
    if (!apiRef) return;
    const y = stream ? STREAM_LEVEL : SEA.level;
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const point = new THREE.Vector3();
    const ndc = new THREE.Vector2();
    const projected = new THREE.Vector3();
    const hits: THREE.Intersection[] = [];
    let selection: { pointer: AimPointer } | { keyboard: CastTarget } | null = null;
    let held: AimFocus | null = null;
    let lastPaint = -Infinity;
    let blockersAt = -Infinity;
    let blockers: THREE.Object3D[] = [];

    function screen(target: CastTarget, rect: DOMRect) {
      projected.set(target.x, y, target.z).project(camera);
      return {
        x: (projected.x + 1) * rect.width / 2,
        y: (1 - projected.y) * rect.height / 2,
        inFront: Math.abs(projected.z) <= 1,
      };
    }

    function waterPoint(x: number, y: number, rect: DOMRect) {
      if (!rect.width || !rect.height) return null;
      ray.setFromCamera(ndc.set(x / rect.width * 2 - 1, 1 - y / rect.height * 2), camera);
      return ray.ray.intersectPlane(plane, point) ? { x: point.x, z: point.z } : null;
    }

    function inCamera(x: number, y: number, rect: DOMRect) {
      return x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    }

    function overCanvas(x: number, y: number, rect: DOMRect) {
      return inCamera(x, y, rect) && document.elementFromPoint(rect.left + x, rect.top + y) === canvas;
    }

    function standing() {
      const { pos, airborne } = sim.current;
      return !airborne && (stream || pos.y < 0.2);
    }

    function facing(): CastTarget | null {
      if (!standing()) return null;
      const { pos, heading } = sim.current;
      const aim = stream ? streamFishingDefault(pos.x, pos.y, pos.z, heading) : hallFishingCastAt(pos.x, pos.z, heading);
      return aim ? { x: aim.targetX, z: aim.targetZ } : null;
    }

    function valid(target: CastTarget | null) {
      if (!target || !standing()) return false;
      const { pos } = sim.current;
      return Boolean(stream ? streamFishingTargetAt(pos.x, pos.y, pos.z, target) : hallFishingTargetAt(pos.x, pos.z, target));
    }

    function pick(x: number, y: number, rect: DOMRect) {
      const target = waterPoint(x, y, rect);
      if (!valid(target)) return null;
      // A deck or rock under the reticle wins over water hidden behind it.
      const now = performance.now();
      if (now - blockersAt > 250) {
        blockersAt = now;
        blockers = scene.getObjectsByProperty("name", "fishing-deck");
        const rocks = scene.getObjectByName("nature-rocks");
        if (rocks) blockers.push(rocks);
      }
      ray.far = ray.ray.origin.distanceTo(point);
      hits.length = 0;
      ray.intersectObjects(blockers, true, hits);
      return hits.length ? null : target;
    }

    function keyboardStart(rect: DOMRect) {
      if (selection && "keyboard" in selection) return selection.keyboard;
      const { pos, heading } = sim.current;
      const forward = facing();
      if (forward) {
        const p = screen(forward, rect);
        if (p.inFront && overCanvas(p.x, p.y, rect) && pick(p.x, p.y, rect)) return forward;
      }
      // Repositioning with WASD can leave the player facing inland. Find nearby visible water first.
      for (const distance of [HALL_CAST_LENGTH, 2.4, 7, 8.5]) {
        for (let i = 0; i < 16; i++) {
          const a = heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8;
          const target = { x: pos.x + Math.sin(a) * distance, z: pos.z + Math.cos(a) * distance };
          if (!valid(target)) continue;
          const p = screen(target, rect);
          if (p.inFront && overCanvas(p.x, p.y, rect) && pick(p.x, p.y, rect)) return target;
        }
      }
      return null;
    }

    function paint(): AimResult {
      const el = marker?.current;
      if (!el || !selection) return "invalid";
      camera.updateMatrixWorld();
      lastPaint = performance.now();
      const rect = canvas.getBoundingClientRect();
      const p = "pointer" in selection
        ? { x: selection.pointer.clientX - rect.left, y: selection.pointer.clientY - rect.top, inFront: true }
        : screen(selection.keyboard, rect);
      el.hidden = !p.inFront || !inCamera(p.x, p.y, rect);
      const target = !el.hidden ? pick(p.x, p.y, rect) : null;
      focusRef.current = "keyboard" in selection && standing() ? { point: selection.keyboard, source: "keyboard" }
        : target ? { point: target, source: "pointer" } : held;
      if (el.hidden) return "invalid";
      const state = target ? "valid" : "invalid";
      if (el.dataset.state !== state) el.dataset.state = state;
      const transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
      if (el.style.transform !== transform) el.style.transform = transform;
      return state;
    }

    const clear = () => {
      selection = null;
      focusRef.current = held;
      if (marker?.current) marker.current.hidden = true;
    };
    apiRef.current = {
      preview: ({ clientX, clientY }) => {
        selection = { pointer: { clientX, clientY } };
        paint();
      },
      leave: () => { if (selection && "pointer" in selection) clear(); },
      steer: (arrow) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return "invalid";
        const start = keyboardStart(rect);
        const { pos, heading } = sim.current;
        const angle = start ? Math.atan2(start.x - pos.x, start.z - pos.z) : heading;
        const reach = start ? Math.hypot(start.x - pos.x, start.z - pos.z) : HALL_CAST_LENGTH;
        const [dx, dy] = AIM_ARROWS[arrow];
        // Left/right really rotate the aim around the player, rather than sliding a screen cursor.
        // The camera's right vector gives the sign even on the opposite shore.
        const right = camera.matrixWorld.elements;
        const sign = Math.cos(angle) * right[0] - Math.sin(angle) * right[2] >= 0 ? 1 : -1;
        const yaw = angle + dx * sign * YAW_STEP;
        const distance = THREE.MathUtils.clamp(reach - dy * REACH_STEP, 1.05, HALL_AIM_RANGE - 0.01);
        const target = { x: pos.x + Math.sin(yaw) * distance, z: pos.z + Math.cos(yaw) * distance };
        selection = { keyboard: target };
        return paint();
      },
      target: (pointer) => {
        if (!pointer && !(selection && "keyboard" in selection)) return facing();
        const rect = canvas.getBoundingClientRect();
        if (pointer) {
          const x = pointer.clientX - rect.left;
          const y = pointer.clientY - rect.top;
          return inCamera(x, y, rect) ? pick(x, y, rect) : null;
        }
        if (!selection || !("keyboard" in selection)) return null;
        const p = screen(selection.keyboard, rect);
        return p.inFront && pick(p.x, p.y, rect) ? selection.keyboard : null;
      },
      hold: (point) => {
        const locked: AimFocus = { point, source: "cast" };
        held = locked;
        clear();
        return () => {
          if (held !== locked) return;
          held = null;
          if (focusRef.current === locked) focusRef.current = null;
        };
      },
      clear,
    };
    // A stationary mouse still needs feedback while the camera follows the player.
    update.current = () => { if (selection && performance.now() - lastPaint >= 33) paint(); };
    if (debugSeam) debugSeam.projectFishingPoint = ({ x, y, z }) => {
      const p = projected.set(x, y, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + (p.x + 1) * rect.width / 2, y: rect.top + (1 - p.y) * rect.height / 2 };
    };
    return () => {
      held = null;
      clear();
      apiRef.current = null;
      update.current = null;
      if (debugSeam) delete debugSeam.projectFishingPoint;
    };
  }, [apiRef, camera, canvas, marker, scene, sim, stream]);

  return { update, focus: focusRef };
}
