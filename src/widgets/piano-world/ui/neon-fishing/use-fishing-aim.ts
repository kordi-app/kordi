import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HALL_AIM_RANGE, HALL_CAST_LENGTH, hallFishingDefault, hallFishingTargetAt, streamFishingDefault, streamFishingTargetAt } from "../../engine/hall-shore";
import { touchesFishingRock } from "../../engine/fishing-rocks";
import type { PlayerSim } from "../../engine/player";
import { nearSpring, SPRING } from "../../engine/summit-water";
import { SEA, STREAM_LEVEL } from "../../engine/water";
import type { CastTarget } from "../../fishing-target";
import { debugSeam } from "../../lib/debug-seam";
import { AIM_ARROWS, type AimArrow, type AimPointer, type AimResult, type FishingAim } from "./aim";

const TAP_YAW = Math.PI / 180;
const TAP_REACH = 0.08;
const MAX_YAW_PER_SECOND = THREE.MathUtils.degToRad(150);
const MAX_REACH_PER_SECOND = 6;
const ACCELERATION_SECONDS = 0.55;
type AimFocus = { point: CastTarget; source: "keyboard" | "pointer" | "cast" };
type DefaultCast = { site: "front" | "north" | "stream"; distance: number; point: CastTarget };

export function useFishingAim(
  sim: RefObject<PlayerSim>,
  apiRef: RefObject<FishingAim | null> | undefined,
  stream: boolean | undefined,
) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const update = useRef<(() => void) | null>(null);
  const focusRef = useRef<AimFocus | null>(null);
  const landingRef = useRef<CastTarget | null>(null);
  const lastCast = useRef<{ point: CastTarget; stream: boolean; source: "keyboard" | "pointer" } | null>(null);
  // Share the rock-cleared cast between the prompt, camera and input handlers.
  const lastFacing = useRef<{ x: number; y: number; z: number; heading: number; stream?: boolean; cast: DefaultCast | null } | null>(null);
  const defaultCast = useCallback(() => {
    const { pos: { x, y, z }, heading } = sim.current;
    const last = lastFacing.current;
    if (last && last.x === x && last.y === y && last.z === z && last.heading === heading && last.stream === stream) return last.cast;
    const aim = stream ? streamFishingDefault(x, y, z, heading) : hallFishingDefault(x, z, heading);
    const cast = aim && { site: aim.site, distance: aim.distance, point: { x: aim.targetX, z: aim.targetZ } };
    lastFacing.current = { x, y, z, heading, stream, cast };
    return cast;
  }, [sim, stream]);

  useEffect(() => {
    if (!apiRef) return;
    const start = sim.current.pos;
    const y = stream ? (nearSpring(start.x, start.y, start.z) ? SPRING.level : STREAM_LEVEL) : SEA.level;
    const ray = new THREE.Raycaster();
    const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 11.99);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const point = new THREE.Vector3();
    const ndc = new THREE.Vector2();
    const projected = new THREE.Vector3();
    const hits: THREE.Intersection[] = [];
    let selection: { pointer: AimPointer } | { keyboard: CastTarget } | null = null;
    let held: AimFocus | null = null;
    const arrows = new Map<AimArrow, { horizontal: number; radial: number; sampledAt: number; heldFor: number; stickAmount?: number }>();
    let reportAim: ((status: AimResult) => void) | undefined;
    let lastPick = -Infinity;
    let blockersAt = -Infinity;
    let blockers: THREE.Object3D[] = [];
    let rocks: THREE.Object3D[] = [];
    let overhead: { x: number; z: number; blocked: boolean } | null = null;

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
      const target = defaultCast()?.point;
      return target && !rockOver(target) ? target : null;
    }

    function valid(target: CastTarget | null) {
      if (!target || !standing() || (!stream && touchesFishingRock(target, .35))) return false;
      const { pos } = sim.current;
      return Boolean(stream ? streamFishingTargetAt(pos.x, pos.y, pos.z, target) : hallFishingTargetAt(pos.x, pos.z, target));
    }

    function refreshBlockers() {
      const now = performance.now();
      if (now - blockersAt > 250) {
        blockersAt = now;
        rocks = scene.getObjectsByProperty("name", "fishing-obstacle");
        const nature = scene.getObjectByName("nature-rocks");
        if (nature) rocks.push(nature);
        blockers = [...scene.getObjectsByProperty("name", "fishing-deck"), ...rocks];
        overhead = null;
      }
    }

    function rockOver(target: CastTarget) {
      refreshBlockers();
      if (overhead && Math.abs(overhead.x - target.x) < .0001 && Math.abs(overhead.z - target.z) < .0001)
        return overhead.blocked;
      down.ray.origin.set(target.x, y + 12, target.z);
      hits.length = 0;
      down.intersectObjects(rocks, true, hits);
      overhead = { ...target, blocked: hits.length > 0 };
      return overhead.blocked;
    }

    function pick(x: number, y: number, rect: DOMRect) {
      const target = waterPoint(x, y, rect);
      if (!target || !valid(target) || rockOver(target)) return null;
      // Reject water actually hidden by a deck or a rock, even when the ray
      // reaches a valid water point farther away.
      ray.far = ray.ray.origin.distanceTo(point);
      hits.length = 0;
      ray.intersectObjects(blockers, true, hits);
      return hits.length ? null : target;
    }

    function keyboardStart(rect: DOMRect) {
      if (selection && "keyboard" in selection) return selection.keyboard;
      // Continue from the displayed landing point even while the camera is moving.
      const current = selection ? selectedTarget() ?? reachableCast() ?? facing() : selectedTarget();
      if (current) return current;
      const { pos, heading } = sim.current;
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

    function reachableCast() {
      const prior = lastCast.current;
      if (!prior || prior.stream !== Boolean(stream) || !standing()) return null;
      if (valid(prior.point) && !rockOver(prior.point)) return prior.point;
      lastCast.current = null;
      return null;
    }

    function selectedTarget(remembered = !selection ? reachableCast() : null): CastTarget | null {
      if (!selection && !remembered) return facing();
      if (selection && "pointer" in selection) {
        camera.updateMatrixWorld();
        const rect = canvas.getBoundingClientRect();
        const x = selection.pointer.clientX - rect.left;
        const y = selection.pointer.clientY - rect.top;
        return inCamera(x, y, rect) ? pick(x, y, rect) : null;
      }
      const source = selection ? selection.keyboard : remembered;
      // A confirmed world point doesn't turn into a different target just
      // because the camera is easing around the deck. The water and overhead
      // rock tests still apply to keyboard casts, independent of the view ray.
      return source && valid(source) && !rockOver(source) ? source : null;
    }

    function refresh(): AimResult {
      lastPick = performance.now();
      const remembered = !selection && !held ? reachableCast() : null;
      const target = held ? null : selectedTarget(remembered);
      landingRef.current = target;
      focusRef.current = selection && "keyboard" in selection && standing()
        ? { point: selection.keyboard, source: "keyboard" }
        : selection && target ? { point: target, source: "pointer" }
          : remembered ? { point: remembered, source: lastCast.current?.source ?? "pointer" } : held;
      return target ? "valid" : "invalid";
    }

    function releaseArrow(arrow?: AimArrow) {
      if (arrow) arrows.delete(arrow);
      else arrows.clear();
      if (!arrows.size) reportAim = undefined;
    }

    function adjust(start: CastTarget, yawDelta: number, reachDelta: number) {
      const { pos } = sim.current;
      const yaw = Math.atan2(start.x - pos.x, start.z - pos.z) + yawDelta;
      const reach = THREE.MathUtils.clamp(Math.hypot(start.x - pos.x, start.z - pos.z) + reachDelta, 1.05, HALL_AIM_RANGE - 0.01);
      selection = { keyboard: { x: pos.x + Math.sin(yaw) * reach, z: pos.z + Math.cos(yaw) * reach } };
      return refresh();
    }

    const clear = () => {
      releaseArrow();
      selection = null;
      focusRef.current = held;
      landingRef.current = null;
    };
    function remember(point: CastTarget, source?: "keyboard" | "pointer") {
      const previous = lastCast.current;
      // A restored mouse target still guides the rod, without panning away
      // from the stretch of water the player will click next.
      const same = previous?.stream === Boolean(stream) && previous.point.x === point.x && previous.point.z === point.z;
      lastCast.current = { point, stream: Boolean(stream), source: source ?? (same ? previous.source : "pointer") };
    }
    apiRef.current = {
      preview: ({ clientX, clientY }) => {
        releaseArrow();
        selection = { pointer: { clientX, clientY } };
        refresh();
      },
      leave: () => { if (selection && "pointer" in selection) { clear(); refresh(); } },
      pressArrow: (arrow, onStatus, stickAmount) => {
        if (held) return;
        const active = arrows.get(arrow);
        if (active) {
          active.stickAmount = stickAmount;
          return;
        }
        camera.updateMatrixWorld();
        const { pos, heading } = sim.current;
        const start = keyboardStart(canvas.getBoundingClientRect()) ?? {
          x: pos.x + HALL_CAST_LENGTH * Math.sin(heading), z: pos.z + HALL_CAST_LENGTH * Math.cos(heading),
        };
        const angle = Math.atan2(start.x - pos.x, start.z - pos.z);
        const [dx, dy] = AIM_ARROWS[arrow];
        // Keep left/right consistent through the camera orbit until this key is released.
        const right = camera.matrixWorld.elements;
        const horizontal = dx * (Math.cos(angle) * right[0] - Math.sin(angle) * right[2] >= 0 ? 1 : -1);
        arrows.set(arrow, { horizontal, radial: -dy, sampledAt: performance.now(), heldFor: 0, stickAmount });
        reportAim = onStatus;
        onStatus(stickAmount == null ? adjust(start, horizontal * TAP_YAW, -dy * TAP_REACH) : adjust(start, 0, 0));
      },
      releaseArrow,
      target: (pointer) => {
        if (!pointer) return selectedTarget();
        camera.updateMatrixWorld();
        const rect = canvas.getBoundingClientRect();
        const x = pointer.clientX - rect.left;
        const y = pointer.clientY - rect.top;
        return inCamera(x, y, rect) ? pick(x, y, rect) : null;
      },
      hold: (point, origin) => {
        const locked: AimFocus = { point, source: "cast" };
        remember(point, origin ?? (selection ? ("keyboard" in selection ? "keyboard" : "pointer") : undefined));
        held = locked;
        clear();
        return () => {
          if (held !== locked) return;
          held = null;
          if (focusRef.current === locked) focusRef.current = null;
        };
      },
      remember,
      clear,
    };
    // A stationary mouse still needs feedback while the camera follows the player.
    update.current = () => {
      const now = performance.now();
      if (arrows.size && selection && "keyboard" in selection) {
        let yaw = 0, reach = 0;
        for (const key of arrows.values()) {
          const dt = Math.min(now - key.sampledAt, 100) / 1000;
          key.sampledAt = now;
          // The pad already applies a radial dead zone. Preserve its analog travel without key repeat or acceleration.
          if (key.stickAmount != null) {
            yaw += key.horizontal * key.stickAmount * THREE.MathUtils.degToRad(42) * dt;
            reach += key.radial * key.stickAmount * 2.4 * dt;
            continue;
          }
          // Sample the middle of the frame so the same hold feels similar at different frame rates.
          const speed = THREE.MathUtils.smoothstep(key.heldFor + dt / 2, 0, ACCELERATION_SECONDS);
          key.heldFor += dt;
          yaw += key.horizontal * MAX_YAW_PER_SECOND * speed * dt;
          reach += key.radial * MAX_REACH_PER_SECOND * speed * dt;
        }
        if (yaw || reach) {
          const wasValid = landingRef.current !== null;
          const status = adjust(selection.keyboard, yaw, reach);
          if (wasValid !== (status === "valid")) reportAim?.(status);
          return;
        }
      }
      if (!selection || now - lastPick >= 33) refresh();
    };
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
  }, [apiRef, camera, canvas, defaultCast, scene, sim, stream]);

  return { update, focus: focusRef, landing: landingRef, defaultCast };
}
