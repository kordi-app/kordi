import { useEffect, useRef } from "react";

/** A drag that started on the scenery owns the view independently of either thumb control. */
export function useTouchCamera(canvas: HTMLCanvasElement, enabled: boolean) {
  const yaw = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    let drag: { id: number; x: number } | null = null;
    function down(event: PointerEvent) {
      if (drag || event.pointerType !== "touch") return;
      drag = { id: event.pointerId, x: event.clientX };
      canvas.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent) {
      if (drag?.id !== event.pointerId) return;
      yaw.current -= (event.clientX - drag.x) * Math.PI / Math.max(canvas.clientWidth / 2, 1);
      drag.x = event.clientX;
    }
    function reset() {
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      drag = null;
    }
    function end(event: PointerEvent) {
      if (drag?.id === event.pointerId) reset();
    }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("lostpointercapture", end);
    window.addEventListener("blur", reset);
    window.addEventListener("resize", reset);
    return () => {
      reset();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
      window.removeEventListener("blur", reset);
      window.removeEventListener("resize", reset);
    };
  }, [canvas, enabled]);
  return yaw;
}
