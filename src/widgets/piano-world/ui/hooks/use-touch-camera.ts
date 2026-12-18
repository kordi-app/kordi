import { isHuntingField } from "../../engine/hunting-field";
import { bindHuntMouse } from "../meadow/hunt-mouse";
import type { Session } from "../meadow/session";
import { useEffect, useRef } from "react";
import type { RegionDef } from "../../engine/regions";
import { defaultPitch, maxPitch, minPitch } from "../citadel/framing";

/** Keyboard movement follows the same heading as the mouse-controlled view. */
export function supportsMouseOrbit(region: RegionDef) {
  return region.id === "citadel" || region.id === "yeoul" || isHuntingField(region.id) || region.island === true || !!region.course;
}

/** Only a pointer that started on the scenery owns the view. A second thumb
 * can still operate the stick independently. Keep the island's orbit separate. */
export function useWorldOrbit(canvas: HTMLCanvasElement, enabled: boolean, region: RegionDef, hunt?: Session) {
  const keep = region.id === "citadel";
  const mouseOrbit = supportsMouseOrbit(region);
  const touch = useRef({ yaw: 0, pitch: defaultPitch });
  const hall = useRef({ yaw: 0, pitch: defaultPitch });
  const course = useRef({ yaw: 0, pitch: defaultPitch });
  const citadel = useRef({ yaw: 0, pitch: defaultPitch });
  const countryside = useRef({ yaw: 0, pitch: defaultPitch });
  const orbit = keep ? citadel : region.island ? hall : region.course ? course : mouseOrbit ? countryside : touch;
  useEffect(() => {
    if (!enabled) return;
    let drag: { id: number; x: number; y: number; travel: number } | null = null;
    const locked = () => document.pointerLockElement === canvas;
    function rotate(dx: number, dy: number, mouse: boolean) {
      const radians = mouse ? 0.0045 : (2 * Math.PI) / Math.max(canvas.clientWidth, 1);
      orbit.current.yaw -= dx * radians;
      if (keep) {
        const vertical = mouse ? radians : Math.PI / Math.max(canvas.clientHeight, 1);
        orbit.current.pitch = Math.max(minPitch, Math.min(maxPitch, orbit.current.pitch + dy * vertical));
      }
    }
    function down(event: PointerEvent) {
      if (drag || locked() || (hunt && event.pointerType === "mouse")) return;
      if (event.pointerType !== "touch" && (!mouseOrbit || (event.button !== 0 && event.button !== 2))) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
      canvas.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent) {
      if (locked() || drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x,
        dy = event.clientY - drag.y;
      // Ignore small mouse movements during a click.
      if (!keep && event.pointerType === "mouse" && drag.travel === 0 && Math.abs(dx) < 4) return;
      drag.travel += Math.abs(dx) + Math.abs(dy);
      drag.x = event.clientX;
      drag.y = event.clientY;
      rotate(dx, dy, event.pointerType !== "touch");
    }
    function mouseMove(event: MouseEvent) {
      if (locked()) rotate(event.movementX, event.movementY, true);
    }
    function release() {
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      drag = null;
    }
    function reset() {
      release();
      if (keep && locked()) document.exitPointerLock();
    }
    function end(event: PointerEvent) {
      if (drag?.id !== event.pointerId) return;
      const click =
        event.type === "pointerup" && event.pointerType === "mouse" && event.button === 0 && drag.travel < 4;
      release();
      if (keep && click && canvas.requestPointerLock) {
        // Drag remains available in embedded browsers that refuse pointer lock.
        try {
          canvas.requestPointerLock()?.catch(() => {});
        } catch {
          return;
        }
      }
    }
    function context(event: MouseEvent) {
      event.preventDefault();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") reset();
    }
    function visibility() {
      if (document.hidden) reset();
    }
    const unbind = hunt && bindHuntMouse(canvas, hunt, dx => rotate(dx, 0, true));
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("lostpointercapture", end);
    if (mouseOrbit) canvas.addEventListener("contextmenu", context);
    if (keep) document.addEventListener("mousemove", mouseMove);
    document.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", reset);
    window.addEventListener("resize", reset);
    return () => {
      unbind?.();
      reset();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
      canvas.removeEventListener("contextmenu", context);
      document.removeEventListener("mousemove", mouseMove);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", reset);
      window.removeEventListener("resize", reset);
    };
  }, [canvas, enabled, keep, mouseOrbit, orbit, hunt]);
  return orbit;
}
