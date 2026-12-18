import { afterEach, expect, it, vi } from "vitest";
import { bindHuntMouse } from "./hunt-mouse";
import { createSession } from "./session";

afterEach(() => vi.unstubAllGlobals());

it("keeps looking while attacking, selects heavy on Shift+left only and ignores touch and menu clicks", () => {
  const canvas = new EventTarget() as HTMLCanvasElement;
  vi.stubGlobal("document", canvas);
  vi.stubGlobal("window", new EventTarget());
  const session = createSession();
  session.enable(true);
  const turn = vi.fn();
  const detach = bindHuntMouse(canvas, session, turn);
  const press = (button = 0, shiftKey = false) =>
    canvas.dispatchEvent(Object.assign(new Event("mousedown"), { button, shiftKey }));
  const look = () => canvas.dispatchEvent(Object.assign(new Event("mousemove"), { movementX: 11 }));
  const h = session.fight;
  look();
  press(2);
  expect(h.buffer).toBeNull();
  press();
  look();
  expect(turn.mock.calls).toEqual([[11], [11]]);
  expect(h.buffer).toBe("cut");
  expect(h.held).toBe(true);
  window.dispatchEvent(Object.assign(new Event("mouseup"), { button: 0 }));
  expect(h.held).toBe(false);
  press(0, true);
  expect(h.buffer).toBe("chord");
  session.enable(false);
  press();
  look();
  expect(turn).toHaveBeenCalledTimes(2);
  expect(h.buffer).toBeNull();
  session.enable(true);
  canvas.dispatchEvent(Object.assign(new Event("pointerdown"), { pointerType: "touch" }));
  press();
  expect(h.buffer).toBeNull();
  detach();
});
