import { idleInput, type Direction } from "./physics";

const DOUBLE_TAP_MS = 260;

/** Keyboard codes and touch buttons have separate identities, even when they point the same way. */
export class DirectionInput {
  readonly input = idleInput();
  private held = new Map<string, Direction | "runHeld">();
  private lastKey: string | null = null;
  private lastDown = 0;
  private runKey: string | null = null;

  pressRun(key: string) {
    this.held.set(key, "runHeld");
    this.input.runHeld = true;
  }

  press(key: string, direction: Direction, now: number) {
    if (this.held.has(key)) return;
    if (key === this.lastKey && now - this.lastDown <= DOUBLE_TAP_MS) {
      this.input.runDirection = direction;
      this.runKey = key;
    }
    this.held.set(key, direction);
    this.input[direction] = true;
    this.lastKey = key;
    this.lastDown = now;
  }

  release(key: string, cancelled = false) {
    const direction = this.held.get(key);
    if (!direction) return;
    this.held.delete(key);
    this.input[direction] = [...this.held.values()].includes(direction);
    if (this.runKey === key) {
      this.input.runDirection = null;
      this.runKey = null;
    }
    if (cancelled && this.lastKey === key) this.lastKey = null;
  }

  reset() {
    this.held.clear();
    this.lastKey = this.runKey = null;
    Object.assign(this.input, idleInput());
  }
}
