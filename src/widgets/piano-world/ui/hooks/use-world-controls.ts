"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { shouldIgnoreKey } from "@/shared/lib/dom/should-ignore-key";
import { KEY_TO_DIRECTION } from "../../engine/physics";
import { DirectionInput } from "../../engine/direction-input";

import { EMOTES } from "../../engine/interactables";
import { emoteKeys, matchesKey } from "../world-keys";

export const WORLD_SHORTCUTS = [
  { kind: "inventory", key: "I", title: "inventory" },
  { kind: "equipment", key: "U", title: "equipmentWindow" },
  { kind: "stats", key: "C", title: "statsWindow" },
  { kind: "guide", key: "B", title: "guide" },
  { kind: "help", key: "H", title: "help" },
] as const;
export type InventoryWindow = (typeof WORLD_SHORTCUTS)[number]["kind"];

interface ControlHandlers {
  panelOpen: boolean;
  suspended: boolean;
  allowPanelMovement?: boolean;
  /** first gesture: unlock audio */
  onGesture: () => void;
  onTogglePerformance: () => void;
  /** E / Enter; return true if it did something (so the key is swallowed) */
  onInteract: () => boolean;
  /** 5–8 */
  onEmote: (index: number) => void;
  /** Escape; return true if it closed something */
  onEscape: () => boolean;
}

/**
 * Keyboard and touch input for the world. Movement keys are only captured
 * while the world is on screen (so arrows still scroll the page otherwise),
 * never while you're typing in a field, and Space/Enter never while a button
 * or link has focus.
 */
export function useWorldControls(handlers: ControlHandlers) {
  const [directions] = useState(() => new DirectionInput());
  const input = useRef(directions.input);
  const [inventoryOpen, setInventoryOpen] = useState<InventoryWindow | null>(null);
  const containerRef = useRef<HTMLElement>(null);
  const inventoryReturnFocus = useRef<HTMLElement | null>(null);
  const changeInventory = useCallback((open: InventoryWindow | null, keyboardTrigger?: HTMLElement | null) => {
    if (open) inventoryReturnFocus.current = keyboardTrigger ?? containerRef.current;
    directions.reset();
    setInventoryOpen(open);
  }, [directions]);
  // Assume visible until the observer reports otherwise, so the first frame always draws
  const visibleRef = useRef(true);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // The sidebar outlives the route change and can keep focus on the link that opened the world.
    // Hand off that focus only, so unrelated controls keep their keyboard behavior.
    const focused = document.activeElement;
    if (focused instanceof HTMLAnchorElement && focused.origin === location.origin && focused.pathname === location.pathname) {
      containerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.intersectionRatio > 0.4;
        if (!visibleRef.current) directions.reset();
        setVisible(entry.isIntersecting);
      },
      { threshold: [0, 0.4] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [directions]);

  useEffect(() => {
    if (handlers.suspended || (handlers.panelOpen && !handlers.allowPanelMovement)) directions.reset();
  }, [handlers.suspended, handlers.panelOpen, handlers.allowPanelMovement, directions]);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (handlers.suspended || e.defaultPrevented || e.isComposing) return;
    if (!inventoryOpen && e.code === "Escape" && handlers.onEscape()) return;
    // Fields keep their keys, and Space/Enter on a focused button or link activate it.
    if (!visibleRef.current || shouldIgnoreKey(e)) return;
    const inDialog = e.target instanceof Element && e.target.closest('[role="dialog"], [role="alertdialog"], dialog[open]');
    if (e.code === "F3" && !e.shiftKey && !inDialog && !inventoryOpen) {
      e.preventDefault();
      if (!e.repeat) handlers.onTogglePerformance();
      return;
    }
    const shortcut = WORLD_SHORTCUTS.find(({ key }) => e.code === `Key${key}`);
    if (shortcut && !e.repeat && !e.shiftKey && (inventoryOpen || (!handlers.panelOpen && !inDialog))) {
      e.preventDefault();
      changeInventory(inventoryOpen === shortcut.kind ? null : shortcut.kind);
      return;
    }
    if (inventoryOpen) return;
    const direction = KEY_TO_DIRECTION[e.code];
    const runKey = e.code === "ShiftLeft" || e.code === "ShiftRight";
    if ((handlers.panelOpen || inDialog) && !(handlers.panelOpen && handlers.allowPanelMovement && (direction || runKey))) return;
    if (runKey) {
      directions.pressRun(e.code);
      return;
    }

    if (e.code === "KeyE" || e.code === "Enter") {
      if (handlers.onInteract()) e.preventDefault();
      return;
    }
    const emote = EMOTES.findIndex(id => matchesKey(e.code, emoteKeys[id]));
    if (emote !== -1) {
      e.preventDefault();
      if (!e.repeat) handlers.onEmote(emote);
      return;
    }
    if (e.code === "Space") {
      e.preventDefault(); // Space would otherwise scroll the page
      if (!e.repeat) input.current.jump = true;
      input.current.jumpHeld = true;
      handlers.onGesture();
      return;
    }
    if (!direction) return;
    e.preventDefault(); // arrows would otherwise scroll the page
    if (e.repeat) return;
    // Walking from a focused HUD button resumes play, including Space on the next jump.
    const world = containerRef.current;
    if (e.target instanceof HTMLElement && world?.contains(e.target) && e.target !== world) {
      world.focus({ preventScroll: true });
    }
    directions.press(e.code, direction, performance.now());
    handlers.onGesture();
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e);
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") input.current.jumpHeld = false;
      directions.release(e.code);
    };
    const releaseAll = () => directions.reset();
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [directions]);

  // A button clicked with the mouse or a finger lets go of focus straight after: otherwise
  // it keeps it, and Space (which a focused button takes for itself) would press it again
  // instead of jumping. Keyboard activation (Tab, then Enter/Space) keeps focus as it should.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const release = (e: MouseEvent) => {
      if (e.detail === 0) return; // activated from the keyboard
      const control = (e.target as Element | null)?.closest("button, a, [role='button']");
      if (control instanceof HTMLElement && el.contains(control)) control.blur();
    };
    el.addEventListener("click", release);
    return () => el.removeEventListener("click", release);
  }, []);

  /** Reads and clears a pending jump (called once per frame by the scene) */
  const takeJump = useCallback(() => {
    const requested = input.current.jump;
    input.current.jump = false;
    return requested;
  }, []);

  const { onGesture } = handlers;
  const moveStick = useCallback((x: number, z: number) => {
    input.current.stickX = x;
    input.current.stickZ = z;
  }, []);
  /** Touch jump button: press starts the jump, holding makes it higher. */
  const pressJump = useCallback(
    (pressed: boolean) => {
      if (pressed && inventoryOpen) return;
      if (pressed) {
        input.current.jump = true;
        onGesture();
      }
      input.current.jumpHeld = pressed;
    },
    [onGesture, inventoryOpen],
  );

  return { input, containerRef, visible, takeJump, moveStick, pressJump, inventoryOpen, changeInventory, inventoryReturnFocus };
}
