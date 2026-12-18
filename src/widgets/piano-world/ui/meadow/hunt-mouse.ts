import type { Session } from "./session";

/** Look is independent of either button, including while an attack is held.
 * Pointer lock extends the same controls beyond the window edge. */
export function bindHuntMouse(canvas: HTMLCanvasElement, session: Session, turn: (dx: number) => void) {
  const locked = () => document.pointerLockElement === canvas;
  const playing = () => session.active && !session.fight.down;
  let mouse = true;
  function source(event: PointerEvent) {
    mouse = event.pointerType === "mouse";
  }
  function move(event: MouseEvent) {
    if (playing() && (locked() || (mouse && event.target === canvas))) turn(event.movementX);
  }
  function press(event: MouseEvent) {
    // mousedown also fires for the second button of a chord, unlike pointerdown.
    if (!mouse || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || !playing()) return;
    void session.press(event.shiftKey ? "chord" : "cut", "mouse");
    if (locked() || !canvas.requestPointerLock) return;
    try {
      canvas.requestPointerLock()?.catch(() => {});
    } catch {
      // Relative motion within the canvas still works in embedded browsers.
    }
  }
  function release(event?: MouseEvent) {
    if (!event || event.button === 0) session.release("mouse");
  }
  function reset() {
    release();
    if (locked()) document.exitPointerLock();
  }
  function lockChanged() {
    if (!locked()) release();
    else if (!playing()) reset();
  }
  function escape(event: KeyboardEvent) {
    if (event.key === "Escape") reset();
  }
  const unsubscribe = session.stats.subscribe(() => {
    if (session.fight.down) reset();
  });
  canvas.addEventListener("pointerdown", source);
  canvas.addEventListener("pointerover", source);
  canvas.addEventListener("mousedown", press);
  document.addEventListener("mousemove", move);
  document.addEventListener("pointerlockchange", lockChanged);
  window.addEventListener("mouseup", release);
  window.addEventListener("blur", reset);
  window.addEventListener("keydown", escape);
  return () => {
    reset();
    unsubscribe();
    canvas.removeEventListener("pointerdown", source);
    canvas.removeEventListener("pointerover", source);
    canvas.removeEventListener("mousedown", press);
    document.removeEventListener("mousemove", move);
    document.removeEventListener("pointerlockchange", lockChanged);
    window.removeEventListener("mouseup", release);
    window.removeEventListener("blur", reset);
    window.removeEventListener("keydown", escape);
  };
}
