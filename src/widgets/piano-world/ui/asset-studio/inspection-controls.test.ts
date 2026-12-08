import { describe, expect, it, vi } from "vitest";
import { createInspectionCursor, dragTransform, orbitView } from "./inspection-controls";
import { FRAME_COUNT } from "./motion";
import type { Transform } from "./scene-editor";

const transform: Transform = { position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 2, 3] };

describe("inspection controls", () => {
  it("keeps yaw wrapped, pitch bounded, and zoom unchanged while dragging", () => {
    expect(orbitView({ yaw: 175, pitch: 20, zoom: 120 }, -20, 500)).toEqual({ yaw: -173, pitch: 75, zoom: 120 });
    expect(orbitView({ yaw: 0, pitch: -20, zoom: 85 }, 0, -90)).toEqual({ yaw: 0, pitch: -28, zoom: 85 });
  });

  it("preserves drag scales for individual models and world maps", () => {
    expect(dragTransform(transform, "move", 10, 5, false).position).toEqual([1.15, 1.925, 3]);
    expect(dragTransform(transform, "move", 10, 5, true).position[0]).toBeCloseTo(3.8);
    expect(dragTransform(transform, "rotate", 10, 5, false).rotation).toEqual([2.75, 5.5, 0]);
    expect(dragTransform(transform, "scale", -500, 0, false).scale).toEqual([.02, .04, .06]);
    expect(transform.position).toEqual([1, 2, 3]);
  });

  it("publishes only changed display frames and keeps seeking in sync with the renderer", () => {
    const cursor = createInspectionCursor();
    const listener = vi.fn();
    const unsubscribe = cursor.subscribe(listener);
    cursor.frame.current = 2.8;
    cursor.publish(2);
    cursor.publish(2);
    expect(cursor.snapshot()).toBe(2);
    expect(cursor.frame.current).toBe(2.8);
    expect(listener).toHaveBeenCalledTimes(1);
    cursor.seek(100);
    expect(cursor.snapshot()).toBe(FRAME_COUNT - 1);
    expect(cursor.frame.current).toBe(FRAME_COUNT - 1);
    unsubscribe();
    cursor.seek(-1);
    expect(cursor.snapshot()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
