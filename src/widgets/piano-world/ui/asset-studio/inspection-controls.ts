import type { View } from "./asset-stage";
import { FRAME_COUNT } from "./motion";
import type { Transform, XYZ } from "./scene-editor";

export const INSPECTION_MODES = ["camera", "select", "move", "rotate", "scale"] as const;
export type InspectionMode = (typeof INSPECTION_MODES)[number];
export type TransformMode = Exclude<InspectionMode, "camera" | "select">;

export function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value));
}

export function orbitView(view: View, dx: number, dy: number): View {
  const yaw = Math.round(view.yaw - dx * 0.58);
  return { ...view, yaw: ((yaw + 180) % 360 + 360) % 360 - 180, pitch: clamp(Math.round(view.pitch + dy * 0.43), -28, 75) };
}

export function dragTransform(start: Transform, mode: TransformMode, dx: number, dy: number, region: boolean): Transform {
  switch (mode) {
    case "move": {
      const ratio = region ? 0.28 : 0.015;
      return { ...start, position: [start.position[0] + dx * ratio, start.position[1] - dy * ratio, start.position[2]] };
    }
    case "rotate":
      return { ...start, rotation: [start.rotation[0] + dy * 0.55, start.rotation[1] + dx * 0.55, start.rotation[2]] };
    case "scale": {
      const factor = clamp(1 + (dx - dy) / 180, 0.02, 25);
      return { ...start, scale: start.scale.map((axis) => axis * factor) as XYZ };
    }
  }
}

/** The renderer owns the fractional frame; only the timeline listens for UI updates. */
export function createInspectionCursor() {
  const frame = { current: 0 };
  let displayed = 0;
  const listeners = new Set<() => void>();
  const publish = (next: number) => {
    if (displayed === next) return;
    displayed = next;
    listeners.forEach((listener) => listener());
  };
  return {
    frame,
    snapshot: () => displayed,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish,
    seek(next: number) {
      frame.current = clamp(Math.floor(next), 0, FRAME_COUNT - 1);
      publish(frame.current);
    },
  };
}

export type InspectionCursor = ReturnType<typeof createInspectionCursor>;
